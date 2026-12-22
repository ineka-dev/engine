import type { Bounds, CameraView, EngineView, NodeId } from '@ineka/engine'
import { Engine } from '@ineka/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPointer, getPointers, getWheel, isNodeClicked, isPointerDown, isPointerOver, isPointerPressed, isPointerReleased, pointerPlugin } from '../src'

beforeEach(() => void vi.stubGlobal('window', new EventTarget()))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

class FakeCanvas extends EventTarget {
  style = { touchAction: 'pan-y' }
  /** The canvas is at (100, 50) on the page, and twice as small as the view. */
  rect = { left: 100, top: 50, width: 400, height: 300 }
  setPointerCapture = vi.fn()
  getBoundingClientRect = (): DOMRect => this.rect as DOMRect

  send(type: string, props: Record<string, unknown> = {}): Event {
    const event = Object.assign(new Event(type, { cancelable: true }), {
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      clientX: 100,
      clientY: 50,
      button: -1,
      buttons: 0,
      deltaY: 0,
      deltaMode: 0,
    }, props)
    this.dispatchEvent(event)
    return event
  }

  /** A finger, at a position of the view. */
  touch(type: string, pointerId: number, x = 0, y = 0): void {
    const isUp = type === 'pointerup'
    this.send(type, { pointerId, pointerType: 'touch', isPrimary: pointerId === 1, clientX: 100 + x / 2, clientY: 50 + y / 2, button: type === 'pointermove' ? -1 : 0, buttons: isUp ? 0 : 1 })
    // Browsers do this after a finger is lifted.
    if (isUp)
      this.send('pointerleave', { pointerId, pointerType: 'touch' })
  }

  /** The mouse, at a position of the view. */
  mouse(type: string, x: number, y: number, props: Record<string, unknown> = {}): void {
    const defaults = type === 'pointerdown' ? { button: 0, buttons: 1 } : type === 'pointerup' ? { button: 0 } : {}
    this.send(type, { clientX: 100 + x / 2, clientY: 50 + y / 2, ...defaults, ...props })
  }
}

function createView(canvas: FakeCanvas, bounds: Map<NodeId, Bounds> = new Map()): EngineView {
  const camera: CameraView = { x: 0, y: 0, zoom: 1, rotation: 0 }
  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    width: 800,
    height: 600,
    worldToView: (x, y) => ({ x: (x - camera.x) * camera.zoom, y: (y - camera.y) * camera.zoom }),
    viewToWorld: (x, y) => ({ x: x / camera.zoom + camera.x, y: y / camera.zoom + camera.y }),
    getBounds: nodeId => bounds.get(nodeId) ?? null,
    setCamera: next => void Object.assign(camera, next),
  }
}

function setup(options?: Parameters<typeof pointerPlugin>[0]): { engine: Engine, canvas: FakeCanvas, bounds: Map<NodeId, Bounds> } {
  const engine = new Engine()
  const canvas = new FakeCanvas()
  const bounds = new Map<NodeId, Bounds>()
  engine.context.view = createView(canvas, bounds)
  engine.use(pointerPlugin(options))
  return { engine, canvas, bounds }
}

describe('the position', () => {
  it('is given in the view and in the world, on a canvas scaled by the page', () => {
    const { engine, canvas } = setup()
    expect(getPointer(engine)).toBeNull()
    canvas.send('pointermove', { clientX: 300, clientY: 200 })
    engine.step(0)
    expect(getPointer(engine)).toMatchObject({ type: 'mouse', view: { x: 400, y: 300 }, world: { x: 400, y: 300 } })
  })

  it('stays right when the camera or the canvas moves under a still mouse', () => {
    const { engine, canvas } = setup()
    canvas.send('pointermove', { clientX: 300, clientY: 200 })
    engine.step(0)
    engine.context.view!.setCamera({ x: 1000, y: 0, zoom: 2, rotation: 0 })
    expect(getPointer(engine)!.world).toEqual({ x: 1200, y: 150 })
    canvas.rect = { left: 0, top: 0, width: 800, height: 600 }
    engine.step(16)
    expect(getPointer(engine)!.view).toEqual({ x: 300, y: 200 })
  })

  it('is gone when the mouse leaves the canvas', () => {
    const { engine, canvas } = setup()
    canvas.mouse('pointerenter', 10, 10)
    engine.step(0)
    const { id } = getPointer(engine)!
    canvas.mouse('pointerleave', -10, 10)
    engine.step(16)
    expect(getPointers(engine)).toEqual([])
    canvas.mouse('pointerenter', 10, 10)
    engine.step(32)
    expect(getPointer(engine)!.id).not.toBe(id)
  })
})

describe('the buttons', () => {
  it('are pressed, down, then released', () => {
    const { engine, canvas } = setup()
    const read = (): boolean[] => [isPointerPressed(engine), isPointerDown(engine), isPointerReleased(engine)]
    canvas.mouse('pointerdown', 10, 10)
    engine.step(0)
    expect(read()).toEqual([true, true, false])
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(1)
    engine.step(16)
    expect(read()).toEqual([false, true, false])
    canvas.mouse('pointerup', 10, 10)
    engine.step(32)
    expect(read()).toEqual([false, false, true])
    engine.step(48)
    expect(read()).toEqual([false, false, false])
  })

  it('can be held together, though browsers send the second one as a move', () => {
    const { engine, canvas } = setup()
    canvas.mouse('pointerdown', 10, 10)
    canvas.mouse('pointermove', 10, 10, { button: 2, buttons: 3 })
    engine.step(0)
    expect([isPointerDown(engine, 'LEFT'), isPointerDown(engine, 'RIGHT'), isPointerDown(engine, 'MIDDLE')]).toEqual([true, true, false])
    canvas.mouse('pointermove', 10, 10, { button: 0, buttons: 2 })
    engine.step(16)
    expect([isPointerDown(engine, 'LEFT'), isPointerDown(engine, 'RIGHT')]).toEqual([false, true])
  })

  it('are not pressed by a drag that comes from the page', () => {
    const { engine, canvas } = setup()
    canvas.mouse('pointerenter', 0, 10, { button: 0, buttons: 1 })
    canvas.mouse('pointermove', 10, 10, { buttons: 1 })
    engine.step(0)
    expect(isPointerDown(engine)).toBe(false)
  })

  it('are released when the page loses the focus, or when the release was not sent', () => {
    const { engine, canvas, bounds } = setup()
    bounds.set(7, { x: 0, y: 0, width: 100, height: 100 })
    canvas.mouse('pointerdown', 10, 10)
    engine.step(0)
    window.dispatchEvent(new Event('blur'))
    engine.step(16)
    expect([isPointerDown(engine), isPointerReleased(engine), isNodeClicked(engine, 7)]).toEqual([false, true, false])

    canvas.mouse('pointerdown', 10, 10, { button: 2, buttons: 2 })
    engine.step(32)
    canvas.mouse('pointermove', 20, 10)
    engine.step(48)
    expect(isPointerDown(engine, 'RIGHT')).toBe(false)
  })
})

describe('touch', () => {
  it('follows each finger', () => {
    const { engine, canvas } = setup()
    canvas.touch('pointerdown', 1, 10, 10)
    engine.step(0)
    canvas.touch('pointerdown', 2, 500, 10)
    canvas.touch('pointermove', 1, 20, 10)
    engine.step(16)
    const [first, second] = getPointers(engine)
    expect([first.view.x, second.view.x]).toEqual([20, 500])
    expect([isPointerPressed(engine), isPointerPressed(engine, 'LEFT', first), isPointerPressed(engine, 'LEFT', second)]).toEqual([true, false, true])
    expect(getPointer(engine)).toBe(first)

    canvas.touch('pointerup', 1, 20, 10)
    engine.step(32)
    expect([isPointerReleased(engine, 'LEFT', first), isPointerDown(engine)]).toEqual([true, true])
    engine.step(48)
    expect(getPointers(engine)).toEqual([second])
    expect(isPointerDown(engine, 'LEFT', first)).toBe(false)
  })

  it.each([30, 60, 240])('gives a tap shorter than a frame, with its position, once to each phase at %i Hz', (rate) => {
    const { engine, canvas, bounds } = setup()
    bounds.set(7, { x: 40, y: 0, width: 20, height: 20 })
    const seen: Record<string, unknown[]> = { 'step': [], 'fixed-step': [] }
    for (const phase of ['step', 'fixed-step'] as const) {
      engine.addSystem(phase, () => {
        if (isPointerPressed(engine) || isPointerDown(engine) || isPointerReleased(engine) || isNodeClicked(engine, 7) || getPointers(engine).length > 0)
          seen[phase].push([isPointerPressed(engine), isPointerReleased(engine), isNodeClicked(engine, 7), isPointerOver(engine, 7), getPointer(engine)?.view.x])
      }, { name: `record ${phase}` })
    }
    engine.step(0)
    canvas.touch('pointerdown', 1, 50, 10)
    canvas.touch('pointerup', 1, 50, 10)
    for (let i = 1; i <= rate / 4; i++)
      engine.step(i * 1000 / rate)
    expect(seen.step).toEqual([[true, true, true, true, 50]])
    expect(seen['fixed-step']).toEqual([[true, true, true, true, 50]])
  })

  it('tells apart two taps to which the browser gives the same ID', () => {
    const { engine, canvas } = setup()
    canvas.touch('pointerdown', 1, 10)
    canvas.touch('pointerup', 1, 10)
    canvas.touch('pointerdown', 1, 90)
    engine.step(0)
    expect(getPointers(engine).map(({ view }) => view.x)).toEqual([10, 90])
    engine.step(20)
    engine.step(40)
    expect(getPointers(engine).map(({ view }) => view.x)).toEqual([90])
  })

  it('does not keep the fingers lifted during a pause', () => {
    const { engine, canvas } = setup()
    engine.step(0)
    engine.pause()
    canvas.touch('pointerdown', 1, 10)
    canvas.touch('pointerup', 1, 10)
    engine.step(20)
    expect(isPointerPressed(engine)).toBe(true)
    engine.step(40)
    expect(getPointers(engine)).toEqual([])
    engine.resume()
    const steps: boolean[] = []
    engine.addSystem('fixed-step', () => steps.push(isPointerPressed(engine)), { name: 'record' })
    engine.step(60)
    expect(steps).toEqual([false])
  })
})

describe('nodes', () => {
  const button: Bounds = { x: 100, y: 100, width: 50, height: 20 }

  it('know when a pointer is over them', () => {
    const { engine, canvas, bounds } = setup()
    bounds.set(7, button)
    canvas.mouse('pointermove', 100, 119)
    engine.step(0)
    expect([isPointerOver(engine, 7), isPointerOver(engine, 8)]).toEqual([true, false])
    canvas.mouse('pointermove', 150, 119)
    engine.step(16)
    expect(isPointerOver(engine, 7)).toBe(false)
    bounds.set(7, { ...button, x: 120 })
    expect(isPointerOver(engine, 7)).toBe(true)
    bounds.delete(7)
    expect(isPointerOver(engine, 7)).toBe(false)
  })

  it('are clicked when the button goes down and up on them', () => {
    const { engine, canvas, bounds } = setup()
    bounds.set(7, button)
    let now = 0
    const click = (from: number, to: number, type = 'pointerup'): boolean[] => {
      canvas.mouse('pointerdown', from, 110)
      engine.step(now += 20)
      const onPress = isNodeClicked(engine, 7)
      canvas.mouse(type, to, 110)
      engine.step(now += 20)
      const onRelease = isNodeClicked(engine, 7)
      engine.step(now += 20)
      return [onPress, onRelease, isNodeClicked(engine, 7)]
    }
    expect(click(110, 120)).toEqual([false, true, false])
    expect(click(110, 300)).toEqual([false, false, false])
    expect(click(300, 110)).toEqual([false, false, false])
    expect(click(110, 110, 'pointercancel')).toEqual([false, false, false])
  })

  it('are not clicked by the right button', () => {
    const { engine, canvas, bounds } = setup()
    bounds.set(7, button)
    canvas.mouse('pointerdown', 110, 110, { button: 2, buttons: 2 })
    canvas.mouse('pointerup', 110, 110, { button: 2 })
    engine.step(0)
    expect([isPointerReleased(engine, 'RIGHT'), isNodeClicked(engine, 7)]).toEqual([true, false])
  })
})

describe('the wheel', () => {
  it.each([30, 240])('gives each move once to each phase at %i Hz', (rate) => {
    const { engine, canvas } = setup()
    const total = { 'step': 0, 'fixed-step': 0 }
    let presses = 0
    engine.addSystem('step', () => {
      total.step += getWheel(engine)
      presses += engine.inputs.get('pointer')!.isPressed('WHEEL_DOWN') ? 1 : 0
    }, { name: 'record' })
    engine.addSystem('fixed-step', () => void (total['fixed-step'] += getWheel(engine)), { name: 'record fixed' })
    engine.step(0)
    canvas.send('wheel', { deltaY: 100 })
    canvas.send('wheel', { deltaY: 3, deltaMode: 1 })
    for (let i = 1; i <= rate / 4; i++)
      engine.step(i * 1000 / rate)
    expect(total.step).toBeCloseTo(200)
    expect(total['fixed-step']).toBeCloseTo(200)
    expect(presses).toBe(1)
  })
})

describe('the page', () => {
  it('keeps its menu and its scroll unless told otherwise', () => {
    const { canvas } = setup()
    expect([canvas.send('contextmenu').defaultPrevented, canvas.send('wheel').defaultPrevented]).toEqual([false, false])
    const { canvas: other } = setup({ blockContextMenu: true, preventScroll: true })
    expect([other.send('contextmenu').defaultPrevented, other.send('wheel').defaultPrevented]).toEqual([true, true])
  })
})

describe('the plugin', () => {
  it('does not depend on the order of the plugins, and follows a new renderer', () => {
    const engine = new Engine().use(pointerPlugin())
    engine.step(0)
    expect([getPointer(engine), isPointerDown(engine)]).toEqual([null, false])

    const [first, second] = [new FakeCanvas(), new FakeCanvas()]
    engine.context.view = createView(first)
    engine.step(16)
    first.mouse('pointerdown', 10, 10)
    engine.step(32)
    expect([isPointerDown(engine), first.style.touchAction]).toEqual([true, 'none'])

    engine.context.view = createView(second)
    engine.step(48)
    expect([isPointerDown(engine), isPointerReleased(engine), first.style.touchAction]).toEqual([false, true, 'pan-y'])
    first.mouse('pointerdown', 10, 10)
    second.mouse('pointermove', 30, 10)
    engine.step(64)
    expect(getPointers(engine).map(({ view }) => view.x)).toEqual([30])

    delete engine.context.view
    second.mouse('pointermove', 40, 10)
    engine.step(80)
    expect(getPointers(engine)).toEqual([])
  })

  it('is an input device', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { engine, canvas } = setup()
    const device = engine.inputs.get('pointer')!
    canvas.touch('pointerdown', 1)
    canvas.send('wheel', { deltaY: -10 })
    engine.step(0)
    expect(device.getActive()).toEqual(['LEFT', 'WHEEL_UP'])
    expect([device.isPressed('LEFT'), device.isReleased('LEFT'), device.getValue('LEFT'), device.getValue('RIGHT')]).toEqual([true, false, 1, 0])
    expect(warn).not.toHaveBeenCalled()
    device.isDown('left')
    expect(warn).toHaveBeenCalledOnce()
  })

  it('leaves nothing behind when it is uninstalled', () => {
    const { engine, canvas } = setup({ blockContextMenu: true })
    canvas.mouse('pointerdown', 10, 10)
    engine.step(0)
    engine.uninstall('pointer')
    canvas.mouse('pointermove', 20, 10)
    engine.step(16)
    expect([engine.inputs.size, 'pointer' in engine.context, getPointer(engine), isPointerDown(engine), getWheel(engine)]).toEqual([0, false, null, false, 0])
    expect([canvas.style.touchAction, canvas.send('contextmenu').defaultPrevented]).toEqual(['pan-y', false])
  })

  it('does nothing outside of a browser', () => {
    vi.unstubAllGlobals()
    const engine = new Engine().use(pointerPlugin())
    engine.step(0)
    expect([getPointer(engine), isPointerOver(engine, engine.rootNode), isNodeClicked(engine, engine.rootNode)]).toEqual([null, false, false])
  })
})
