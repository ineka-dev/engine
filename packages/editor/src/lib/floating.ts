import type { CSSProperties, Ref, ShallowRef } from 'vue'
import type { Box, Edges, Frame, Guide, Limits, Rect, Size } from './layout'
import type { FloatingId, Settings } from './settings'
import { computed, onBeforeUnmount, onMounted, ref, shallowReactive, shallowRef } from 'vue'
import { useSession } from '../session'
import { arrange, findPlace, isOver, MARGIN, snapMove, snapResize, toFrame } from './layout'

export { MARGIN } from './layout'

const KEYBOARD_STEP = 16

interface FloatingBox extends Limits {
  initial: Frame
  element: Ref<HTMLElement | undefined>
  isRigid: boolean
  /** As drawn, for what is only as large as its content. */
  size?: Size
}

/** The windows on the page, which know about each other. */
export interface Desk {
  /** The lines to show while a window is moved. */
  guides: ShallowRef<Guide[]>
  page: Readonly<Ref<Size>>
  active: Ref<FloatingId | null>
  boxes: Map<FloatingId, FloatingBox>
  rects: Readonly<Ref<Map<string, Rect>>>
  getFrame: (id: FloatingId) => Frame
  start: () => void
  stop: () => void
}

const getPage = (): Size => ({ width: globalThis.innerWidth, height: globalThis.innerHeight })

export function createDesk(settings: Settings): Desk {
  const page = ref(getPage())
  const boxes = shallowReactive(new Map<FloatingId, FloatingBox>())
  const active = ref<FloatingId | null>(null)
  const onResize = (): void => {
    page.value = getPage()
  }

  const getFrame = (id: FloatingId): Frame => ({ ...boxes.get(id)!.initial, ...settings.frames[id] })
  const rects = computed(() => arrange(Array.from(boxes, ([id, { minWidth, minHeight, maxWidth, isRigid, size }]): Box => ({
    id,
    frame: isRigid ? { ...getFrame(id), ...size } : getFrame(id),
    limits: { minWidth, minHeight, maxWidth },
    isRigid,
  })), page.value, active.value ?? undefined))

  return {
    guides: shallowRef([]),
    page,
    active,
    boxes,
    rects,
    getFrame,
    start() {
      onResize()
      window.addEventListener('resize', onResize)
    },
    stop: () => window.removeEventListener('resize', onResize),
  }
}

export interface FloatingOptions extends Partial<Limits> {
  initial: Frame
  /** Always as large as its content. */
  isRigid?: boolean
}

export interface Floating {
  frame: Readonly<Ref<Frame>>
  style: Readonly<Ref<CSSProperties>>
  startMove: (event: PointerEvent) => void
  startResize: (event: PointerEvent, edges: Edges) => void
  /** The arrow keys move, and resize with Shift. */
  moveWithKeys: (event: KeyboardEvent) => void
  /** Gives back the first size, along the axes of some edges. */
  resetSize: (edges: Edges) => void
}

/** Lets an element be moved and resized next to the others, and remembers where it was left. */
export function useFloating(id: FloatingId, element: Ref<HTMLElement | undefined>, { initial, isRigid = false, minWidth = 0, minHeight = 0, maxWidth }: FloatingOptions): Floating {
  const { settings, desk } = useSession()
  const limits: Limits = { minWidth, minHeight, maxWidth }
  desk.boxes.set(id, { ...limits, initial, element, isRigid, size: { width: 0, height: 0 } })
  const frame = computed(() => desk.getFrame(id))

  const style = computed<CSSProperties>(() => {
    const { left, top, width, height } = desk.rects.value.get(id)!
    const { side, edge, isHeightFixed, isHeightFilled } = frame.value
    const { width: pageWidth, height: pageHeight } = desk.page.value
    return {
      // From its corner, so that one that is as tall as its content grows from there.
      ...side === 'right' ? { right: `${pageWidth - left - width}px` } : { left: `${left}px` },
      ...edge === 'bottom' ? { bottom: `${pageHeight - top - height}px` } : { top: `${top}px` },
      maxWidth: `${pageWidth - 2 * MARGIN}px`,
      ...!isRigid && { width: `${width}px`, [isHeightFixed || isHeightFilled ? 'height' : 'maxHeight']: `${height}px` },
    }
  })

  const getDrawn = (box: Ref<HTMLElement | undefined>): Rect | null => {
    if (!box.value)
      return null
    // Without the effect of the opening animation.
    const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = box.value
    return { left, top, width, height }
  }
  const getOthers = (): [FloatingId, Rect][] => Array.from(desk.boxes).flatMap(([other, box]) => {
    const rect = other === id ? null : getDrawn(box.element)
    return rect ? [[other, rect] as [FloatingId, Rect]] : []
  })

  /** Remembers a place. What it is left over is on purpose, until one of them moves again. */
  const save = (rect: Rect, change: Partial<Frame>): void => {
    const over: string[] = []
    for (const [other, otherRect] of getOthers()) {
      if (isOver(rect, otherRect) && !isRigid && !desk.boxes.get(other)!.isRigid)
        over.push(other)
      const saved = settings.frames[other]
      if (saved?.over?.includes(id))
        saved.over = saved.over.filter(name => name !== id)
    }
    settings.frames[id] = { ...settings.frames[id], ...change, over }
  }

  const move = (rect: Rect, isFree: boolean): void => {
    const page = desk.page.value
    const { rect: next, guides } = snapMove(rect, getOthers().map(([, other]) => other), page, isFree)
    desk.guides.value = guides
    const { isWidthFilled, isHeightFilled } = frame.value
    save(next, {
      ...toFrame(next, page),
      // It keeps its size when it leaves the sides of the page.
      ...isWidthFilled && next.left !== MARGIN && { width: next.width, isWidthFilled: false },
      ...isHeightFilled && next.top !== MARGIN && { height: next.height, isHeightFixed: true, isHeightFilled: false },
    })
  }

  const resize = (rect: Rect, edges: Edges, delta: { x: number, y: number }, isFree: boolean): void => {
    const page = desk.page.value
    const { rect: next, guides } = snapResize(rect, edges, delta, limits, getOthers().map(([, other]) => other), page, isFree)
    desk.guides.value = guides
    // It stays in its corner, whichever edge is pulled.
    const { side, edge } = frame.value
    save(next, {
      ...edges.x && {
        x: Math.round(side === 'right' ? page.width - next.left - next.width : next.left),
        width: Math.round(next.width),
        isWidthFilled: next.left === MARGIN && next.width === page.width - 2 * MARGIN,
      },
      ...edges.y && {
        y: Math.round(edge === 'bottom' ? page.height - next.top - next.height : next.top),
        height: Math.round(next.height),
        isHeightFixed: true,
        isHeightFilled: next.top === MARGIN && next.height === page.height - 2 * MARGIN,
      },
    })
  }

  /** Follows the pointer until it is released. */
  const track = (event: PointerEvent, onMove: (dx: number, dy: number, isFree: boolean) => void): void => {
    const target = event.currentTarget as HTMLElement
    const controller = new AbortController()
    const { signal } = controller
    event.preventDefault()
    target.setPointerCapture(event.pointerId)
    target.addEventListener('pointermove', (next) => {
      const [dx, dy] = [next.clientX - event.clientX, next.clientY - event.clientY]
      // A click is not a move.
      if (desk.active.value !== id && Math.hypot(dx, dy) < 3)
        return
      desk.active.value = id
      onMove(dx, dy, next.altKey)
    }, { signal })
    const end = (): void => {
      controller.abort()
      desk.active.value = null
      desk.guides.value = []
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      target.addEventListener(type, end, { signal })
  }

  let observer: ResizeObserver | undefined
  onMounted(() => {
    if (isRigid) {
      observer = new ResizeObserver(() => {
        const { width, height } = getDrawn(element)!
        desk.boxes.set(id, { ...desk.boxes.get(id)!, size: { width, height } })
      })
      observer.observe(element.value!)
    }
    else if (!settings.frames[id]) {
      // The first time, it opens where there is room.
      const rect = desk.rects.value.get(id)!
      const others = getOthers().filter(([other]) => !settings.frames[other]?.over?.includes(id)).map(([, other]) => other)
      const place = others.some(other => isOver(rect, other)) ? findPlace(rect, others, desk.page.value) : null
      if (place)
        settings.frames[id] = toFrame(place, desk.page.value)
    }
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    if (desk.active.value === id)
      desk.active.value = null
    desk.boxes.delete(id)
  })

  return {
    frame,
    style,
    startMove(event) {
      // The controls of a header keep working.
      if (event.button !== 0 || (event.target as Element).closest('button, input'))
        return
      const rect = getDrawn(element)!
      track(event, (dx, dy, isFree) => move({ ...rect, left: rect.left + dx, top: rect.top + dy }, isFree))
    },
    startResize(event, edges) {
      if (event.button !== 0)
        return
      const rect = getDrawn(element)!
      track(event, (x, y, isFree) => resize(rect, edges, { x, y }, isFree))
    },
    moveWithKeys(event) {
      const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [0, 0]
      if (x === 0 && y === 0)
        return
      event.preventDefault()
      const rect = getDrawn(element)!
      const delta = { x: x * KEYBOARD_STEP, y: y * KEYBOARD_STEP }
      if (event.shiftKey && !isRigid) {
        // The edge that is not against its corner.
        const { side, edge } = frame.value
        resize(rect, x === 0 ? { y: edge === 'bottom' ? 'top' : 'bottom' } : { x: side === 'right' ? 'left' : 'right' }, delta, true)
      }
      else {
        move({ ...rect, left: rect.left + delta.x, top: rect.top + delta.y }, true)
      }
      desk.guides.value = []
    },
    resetSize(edges) {
      const { width, height, isHeightFixed = false } = initial
      settings.frames[id] = {
        ...settings.frames[id],
        ...edges.x && { width, isWidthFilled: false },
        ...edges.y && { height, isHeightFixed, isHeightFilled: false },
      }
    },
  }
}
