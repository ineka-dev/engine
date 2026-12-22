/**
 * Where the windows go. Only numbers in and out: nothing here knows about the page or the components.
 *
 * - Windows keep the same space from the page and from each other.
 * - A window belongs to a corner, and stays there when the page is resized.
 * - When the page gets too small for two windows, both give some room, and take it back later.
 *   What is saved is what the person chose, never what the page imposed.
 * - Windows that were put over each other on purpose stay that way.
 * - The toolbar is always in sight.
 */

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

/** The distances are from the corner that the window belongs to. */
export interface Frame {
  side: 'left' | 'right' | 'center'
  x: number
  edge: 'top' | 'bottom'
  y: number
  width?: number
  /** The most it takes, until it is resized: it is only as tall as what it shows. */
  height?: number
  isHeightFixed?: boolean
  /** Goes from one side of the page to the other, whatever the size of the page. */
  isWidthFilled?: boolean
  isHeightFilled?: boolean
  /** The windows that it was left over, or under, on purpose. */
  over?: string[]
}

export interface Limits {
  minWidth: number
  minHeight: number
  maxWidth?: number
}

export interface Box {
  id: string
  frame: Frame
  limits: Limits
  /** Cannot be asked for room: the toolbar. */
  isRigid?: boolean
}

export interface Edges {
  x?: 'left' | 'right'
  y?: 'top' | 'bottom'
}

/** A line shown while the edges of two windows are aligned. */
export interface Guide {
  axis: 'x' | 'y'
  at: number
}

/** The space around the page, and between two windows. */
export const MARGIN = 12
/** How close an edge comes to a line before it sticks to it. */
const SNAP = 8
/** Stronger, so that a window does not end up over its neighbor by accident. */
const SNAP_NEIGHBOR = 16

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max))
const getRight = ({ left, width }: Rect): number => left + width
const getBottom = ({ top, height }: Rect): number => top + height

export function isOver(a: Rect, b: Rect): boolean {
  return a.left < getRight(b) && b.left < getRight(a) && a.top < getBottom(b) && b.top < getBottom(a)
}

/** The rectangle of a frame alone on the page: inside the margins, and never larger than the page. */
export function toRect(frame: Frame, page: Size, { minWidth, minHeight }: Limits): Rect {
  const place = (size: number, min: number, distance: number, available: number, isFilled: boolean, isStart: boolean): [number, number] => {
    const room = Math.max(available - 2 * MARGIN, 0)
    if (isFilled)
      return [MARGIN, room]
    // It gives its size before its place.
    const fitted = Math.min(Math.max(Math.min(size, available - MARGIN - distance), Math.min(min, size)), room)
    const start = isStart ? distance : available - distance - fitted
    return [clamp(start, MARGIN, Math.max(MARGIN, available - MARGIN - fitted)), fitted]
  }
  const { side, x, edge, y, width = minWidth, height = minHeight, isWidthFilled = false, isHeightFilled = false } = frame
  const distance = side === 'center' ? (page.width - width) / 2 : x
  const [left, fittedWidth] = place(width, minWidth, distance, page.width, isWidthFilled, side !== 'right')
  const [top, fittedHeight] = place(height, minHeight, y, page.height, isHeightFilled, edge === 'top')
  return { left, top, width: fittedWidth, height: fittedHeight }
}

/** The frame of a rectangle, from the corner it is closest to. */
export function toFrame(rect: Rect, page: Size): Pick<Frame, 'side' | 'x' | 'edge' | 'y'> {
  const place = (start: number, size: number, available: number): [isStart: boolean, distance: number] => {
    const inside = clamp(start, MARGIN, Math.max(MARGIN, available - MARGIN - size))
    const isStart = inside + size / 2 <= available / 2
    return [isStart, Math.round(isStart ? inside : available - inside - size)]
  }
  const [isLeft, x] = place(rect.left, rect.width, page.width)
  const [isTop, y] = place(rect.top, rect.height, page.height)
  return { side: isLeft ? 'left' : 'right', x, edge: isTop ? 'top' : 'bottom', y }
}

/**
 * The rectangles of all the windows, once they have made room for each other.
 * The active one is being moved or resized: it goes where the pointer says.
 */
export function arrange(boxes: readonly Box[], page: Size, active?: string): Map<string, Rect> {
  const rects = new Map(boxes.map(({ id, frame, limits }) => [id, toRect(frame, page, limits)]))
  const isMeant = (a: Box, b: Box): boolean => a.id === active || b.id === active || !!a.frame.over?.includes(b.id) || !!b.frame.over?.includes(a.id)
  const forEachConflict = (callback: (a: Box, b: Box) => void): void => {
    boxes.forEach((a, index) => {
      for (const b of boxes.slice(index + 1)) {
        if (!isMeant(a, b) && isOver(rects.get(a.id)!, rects.get(b.id)!))
          callback(a, b)
      }
    })
  }

  forEachConflict((a, b) => {
    // Only while it is against the page: anywhere else, it was put over the windows on purpose.
    if (a.isRigid !== b.isRigid && (a.isRigid ? a : b).frame.y <= MARGIN)
      avoid(rects, page, a.isRigid ? b : a, a.isRigid ? a : b)
  })
  forEachConflict((a, b) => {
    if (!a.isRigid && !b.isRigid)
      share(rects, a, b)
  })
  return rects
}

/** Moves the edge of a window away from what cannot move. */
function avoid(rects: Map<string, Rect>, page: Size, box: Box, rigid: Box): void {
  const rect = rects.get(box.id)!
  const obstacle = rects.get(rigid.id)!
  const isBelow = rigid.frame.edge === 'bottom'
  const start = isBelow ? MARGIN : getBottom(obstacle) + MARGIN
  const end = isBelow ? obstacle.top - MARGIN : page.height - MARGIN
  // One that hangs from the other edge only gets shorter.
  const isAttached = box.frame.edge === rigid.frame.edge && !box.frame.isHeightFilled
  const height = Math.min(rect.height, isAttached ? end - start : isBelow ? end - rect.top : getBottom(rect) - start)
  if (height < box.limits.minHeight)
    return
  rects.set(box.id, { ...rect, height, top: isBelow ? Math.min(rect.top, end - height) : Math.max(rect.top, start) })
}

/** Two windows on opposite sides of the page give the room that is missing, as much as each can. */
function share(rects: Map<string, Rect>, a: Box, b: Box): void {
  const options = (['x', 'y'] as const).flatMap((axis) => {
    const isStart = ({ frame }: Box): boolean => axis === 'x' ? frame.side !== 'right' : frame.edge === 'top'
    if (isStart(a) === isStart(b))
      return []
    const [first, last] = isStart(a) ? [a, b] : [b, a]
    const [start, size, min] = axis === 'x' ? ['left', 'width', 'minWidth'] as const : ['top', 'height', 'minHeight'] as const
    const [one, two] = [rects.get(first.id)!, rects.get(last.id)!]
    const missing = one[start] + one[size] + MARGIN - two[start]
    const spare = [Math.max(0, one[size] - first.limits[min]), Math.max(0, two[size] - last.limits[min])]
    if (spare[0] + spare[1] < missing)
      return []
    const given = Math.round(missing * spare[0] / (spare[0] + spare[1]))
    return [{
      missing,
      apply() {
        rects.set(first.id, { ...one, [size]: one[size] - given })
        rects.set(last.id, { ...two, [size]: two[size] - (missing - given), [start]: two[start] + missing - given })
      },
    }]
  })
  options.sort((one, two) => one.missing - two.missing)[0]?.apply()
}

/** The free place that is the closest to a rectangle, or null when the page is full. */
export function findPlace(rect: Rect, others: readonly Rect[], page: Size): Rect | null {
  const lefts = [rect.left, MARGIN, page.width - MARGIN - rect.width, ...others.flatMap(other => [other.left, getRight(other) + MARGIN, other.left - MARGIN - rect.width, getRight(other) - rect.width])]
  const tops = [rect.top, MARGIN, page.height - MARGIN - rect.height, ...others.flatMap(other => [other.top, getBottom(other) + MARGIN, other.top - MARGIN - rect.height, getBottom(other) - rect.height])]
  const places = lefts.flatMap(left => tops.map(top => ({ ...rect, left, top })))
    .filter(place => place.left >= MARGIN && place.top >= MARGIN && getRight(place) <= page.width - MARGIN && getBottom(place) <= page.height - MARGIN)
    .filter(place => !others.some(other => isOver(place, other)))
  const getDistance = ({ left, top }: Rect): number => Math.hypot(left - rect.left, top - rect.top)
  return places.sort((a, b) => getDistance(a) - getDistance(b))[0] ?? null
}

interface Line {
  at: number
  reach: number
  /** Shared with another window, and worth showing. */
  isShared: boolean
}

/** The lines that the start or the end of a rectangle can stick to. */
function getLines(axis: 'x' | 'y', isStart: boolean, rect: Rect, others: readonly Rect[], page: Size): Line[] {
  const [start, size, crossStart, crossSize] = axis === 'x' ? ['left', 'width', 'top', 'height'] as const : ['top', 'height', 'left', 'width'] as const
  const pageSize = page[size]
  const lines: Line[] = [{ at: isStart ? MARGIN : pageSize - MARGIN, reach: SNAP, isShared: false }]
  for (const other of others) {
    lines.push({ at: isStart ? other[start] : other[start] + other[size], reach: SNAP, isShared: true })
    // Next to it, when they face each other.
    if (rect[crossStart] < other[crossStart] + other[crossSize] && other[crossStart] < rect[crossStart] + rect[crossSize])
      lines.push({ at: isStart ? other[start] + other[size] + MARGIN : other[start] - MARGIN, reach: SNAP_NEIGHBOR, isShared: false })
  }
  return lines
}

function findLine(value: number, lines: readonly Line[]): Line | undefined {
  return lines
    .filter(({ at, reach }) => Math.abs(at - value) <= reach)
    .sort((a, b) => Math.abs(a.at - value) - Math.abs(b.at - value))[0]
}

export interface Snapped {
  rect: Rect
  guides: Guide[]
}

/** Moves a rectangle to the lines it is close to, and keeps it inside the page. */
export function snapMove(rect: Rect, others: readonly Rect[], page: Size, isFree: boolean = false): Snapped {
  const guides: Guide[] = []
  const next = { ...rect }
  for (const axis of isFree ? [] : ['x', 'y'] as const) {
    const [start, size] = axis === 'x' ? ['left', 'width'] as const : ['top', 'height'] as const
    const first = findLine(rect[start], getLines(axis, true, rect, others, page))
    const last = findLine(rect[start] + rect[size], getLines(axis, false, rect, others, page))
    const [line, end] = last && (!first || Math.abs(last.at - rect[start] - rect[size]) < Math.abs(first.at - rect[start])) ? [last, rect[size]] : [first, 0]
    if (!line)
      continue
    next[start] = line.at - end
    if (line.isShared)
      guides.push({ axis, at: line.at })
  }
  next.left = clamp(next.left, MARGIN, Math.max(MARGIN, page.width - MARGIN - rect.width))
  next.top = clamp(next.top, MARGIN, Math.max(MARGIN, page.height - MARGIN - rect.height))
  return { rect: next, guides }
}

/** Moves some edges of a rectangle, within its limits. The other edges do not move. */
export function snapResize(rect: Rect, edges: Edges, delta: { x: number, y: number }, limits: Limits, others: readonly Rect[], page: Size, isFree: boolean = false): Snapped {
  const guides: Guide[] = []
  const next = { ...rect }
  for (const axis of ['x', 'y'] as const) {
    const edge = edges[axis]
    if (!edge)
      continue
    const [start, size] = axis === 'x' ? ['left', 'width'] as const : ['top', 'height'] as const
    const isStart = edge === 'left' || edge === 'top'
    const min = axis === 'x' ? limits.minWidth : limits.minHeight
    const max = axis === 'x' ? limits.maxWidth ?? Infinity : Infinity
    const fixed = isStart ? rect[start] + rect[size] : rect[start]
    const wanted = (isStart ? rect[start] : rect[start] + rect[size]) + delta[axis]
    const line = isFree ? undefined : findLine(wanted, getLines(axis, isStart, next, others, page))
    const [low, high] = isStart ? [Math.max(MARGIN, fixed - max), fixed - min] : [fixed + min, Math.min(page[size] - MARGIN, fixed + max)]
    const at = clamp(line?.at ?? wanted, low, Math.max(low, high))
    next[start] = isStart ? at : fixed
    next[size] = Math.abs(at - fixed)
    if (line?.isShared && at === line.at)
      guides.push({ axis, at })
  }
  return { rect: next, guides }
}
