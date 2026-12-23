import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addChild, createNode, defineTrait, Engine, hasTrait, InputState, setWorldPosition, setWorldRotation, Transform } from '../src'

const Velocity = defineTrait({ x: 0, y: 0 }, { name: 'Velocity' })

let frame: ((now: number) => void) | null = null
let now = 0

/** Lets the browser draw one frame. */
function nextFrame(duration = 1000 / 60): void {
  const callback = frame
  frame = null
  callback?.(now += duration)
}

beforeEach(() => {
  frame = null
  now = 1000
  vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => {
    frame = callback
    return ++now
  })
  vi.stubGlobal('cancelAnimationFrame', () => frame = null)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function start(engine: Engine): void {
  engine.run()
  nextFrame()
}

describe('loop', () => {
  it('runs the phases in order, whatever the order they were added in', () => {
    const engine = new Engine()
    const order: string[] = []
    for (const phase of ['render', 'transform', 'step', 'fixed-step', 'input'] as const) {
      engine.addSystem(phase, () => {
        expect(engine.phase).toBe(phase)
        order.push(phase)
      })
    }
    start(engine)
    order.length = 0
    nextFrame()
    expect(order).toEqual(['input', 'fixed-step', 'step', 'transform', 'render'])
    expect(engine.phase).toBeNull()
  })

  it('draws the changes made by a step system in the same frame', () => {
    const engine = new Engine()
    const node = createNode(engine, [Transform()])
    let drawn = 0
    engine.addSystem('render', () => drawn = engine.get(Transform).data.worldX[node])
    engine.addSystem('step', () => engine.get(Transform).data.x[node]++)
    start(engine)
    expect(drawn).toBe(1)
  })

  it('goes on when a system fails, and says it once', () => {
    const engine = new Engine()
    const failure = new Error('boom')
    const errors: any[] = []
    const after = vi.fn()
    engine.on('error', error => errors.push(error))
    engine.addSystem('step', () => {
      throw failure
    }, { name: 'broken' })
    engine.addSystem('step', after)
    start(engine)
    nextFrame()
    nextFrame()
    expect(after).toHaveBeenCalledTimes(3)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatchObject({ code: 'SYSTEM:FAILURE', cause: failure })
    expect(errors[0].message).toContain('broken')
  })

  it('goes on when a listener fails', () => {
    const engine = new Engine()
    engine.on('afterStep', () => {
      throw new Error('boom')
    })
    engine.run()
    expect(() => nextFrame()).toThrow('boom')
    expect(frame).not.toBeNull()
  })

  it('does not run twice as fast when restarted during a frame', () => {
    const engine = new Engine()
    engine.addSystem('step', () => {
      engine.stop()
      engine.run()
    })
    const request = vi.fn(requestAnimationFrame)
    engine.run()
    vi.stubGlobal('requestAnimationFrame', request)
    nextFrame()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does not jump forward after a stop', () => {
    const engine = new Engine()
    const fixed = vi.fn()
    const step = vi.fn()
    engine.addSystem('fixed-step', fixed)
    engine.addSystem('step', step)
    start(engine)
    nextFrame()
    engine.stop()
    fixed.mockClear()
    now += 10000
    engine.run()
    nextFrame()
    expect(fixed).not.toHaveBeenCalled()
    expect(step.mock.lastCall![1]).toBe(0)
  })

  it('limits the time a single frame can cover', () => {
    const engine = new Engine()
    const fixed = vi.fn()
    engine.addSystem('fixed-step', fixed)
    start(engine)
    nextFrame(10000)
    expect(fixed).toHaveBeenCalledTimes(15)
    expect(engine.time.delta).toBe(0.25)
  })

  it.each([30, 60, 144, 240])('keeps the fixed rate on a %i Hz display', (rate) => {
    const engine = new Engine()
    const fixed = vi.fn()
    engine.addSystem('fixed-step', fixed)
    start(engine)
    for (let i = 0; i < rate * 10; i++)
      nextFrame(1000 / rate)
    // requestAnimationFrame above moves the clock by 1 ms per frame.
    const seconds = 10 + rate * 10 / 1000
    expect(Math.abs(fixed.mock.calls.length - seconds * 60)).toBeLessThanOrEqual(1)
  })

  it('pauses the game but not the display, and can advance one step', () => {
    const engine = new Engine()
    const ran = { 'input': 0, 'fixed-step': 0, 'step': 0, 'render': 0 }
    for (const phase of Object.keys(ran) as (keyof typeof ran)[])
      engine.addSystem(phase, () => ran[phase]++)
    start(engine)
    engine.pause()
    const before = { ...ran }
    nextFrame()
    nextFrame()
    expect(ran).toEqual({ ...before, input: before.input + 2, render: before.render + 2 })
    engine.stepOnce()
    nextFrame()
    nextFrame()
    expect(ran['fixed-step']).toBe(before['fixed-step'] + 1)
    expect(ran.step).toBe(before.step + 1)
  })

  it('removes, disables and measures systems', () => {
    const engine = new Engine()
    const run = vi.fn()
    const system = engine.addSystem('step', run, { name: 'mine' })
    const measured: string[] = []
    const stop = engine.measureSystems(({ name }, duration) => {
      expect(duration).toBeGreaterThanOrEqual(0)
      measured.push(name)
    })
    const other = vi.fn()
    engine.use({ id: 'tool', install: () => void engine.measureSystems(other) })
    start(engine)
    expect(measured).toEqual(['mine', 'transform'])
    expect(other).toHaveBeenCalledTimes(2)
    // The other one goes on, until its plugin is removed.
    stop()
    nextFrame()
    expect(measured).toHaveLength(2)
    expect(other).toHaveBeenCalledTimes(4)
    engine.uninstall('tool')
    expect(engine.systemListeners).toEqual([])
    run.mockClear()
    nextFrame()
    system.enabled = false
    nextFrame()
    expect(run).toHaveBeenCalledTimes(1)
    engine.removeSystem(system)
    expect(engine.systems.map(({ name }) => name)).toEqual(['transform'])
  })

  it('destroys attached and detached nodes', () => {
    const engine = new Engine()
    const removed = vi.fn()
    engine.get(Velocity).onRemove(removed)
    const attached = createNode(engine, [Velocity()])
    addChild(engine, engine.rootNode, attached)
    const detached = createNode(engine, [Velocity()])
    engine.destroy()
    engine.destroy()
    expect(removed).toHaveBeenCalledTimes(2)
    expect(hasTrait(engine, detached, Velocity)).toBe(false)
    expect(engine.graph.activeNodeCount).toBe(0)
    expect(() => engine.run()).toThrow(/destroyed/)
  })

  it('explains a missing container', () => {
    vi.stubGlobal('document', { querySelector: () => null })
    expect(() => new Engine({ container: '#nope' })).toThrow(/#nope/)
  })
})

describe('input', () => {
  it.each([30, 60, 144, 240])('shows each press once to each clock on a %i Hz display', (rate) => {
    const engine = new Engine()
    const button = new InputState<string>(engine, { name: 'test' })
    let fixed = 0
    let step = 0
    engine.addSystem('fixed-step', () => fixed += Number(button.isPressed('a')))
    engine.addSystem('step', () => step += Number(button.isPressed('a')))
    start(engine)
    for (let i = 0; i < 200; i++) {
      button.press('a')
      for (let j = 0; j < 9; j++)
        nextFrame(1000 / rate)
      button.release('a')
      for (let j = 0; j < 9 + i % 4; j++)
        nextFrame(1000 / rate)
    }
    expect({ fixed, step }).toEqual({ fixed: 200, step: 200 })
  })

  it('sees a tap shorter than a frame', () => {
    const engine = new Engine()
    const button = new InputState<string>(engine, { name: 'test' })
    const seen: boolean[][] = []
    engine.addSystem('step', () => seen.push([button.isPressed('a'), button.isDown('a'), button.isReleased('a')]))
    start(engine)
    button.press('a')
    button.release('a')
    nextFrame()
    nextFrame()
    expect(seen.slice(1)).toEqual([[true, true, true], [false, false, false]])
  })

  it('forgets what was pressed during a pause', () => {
    const engine = new Engine()
    const button = new InputState<string>(engine, { name: 'test' })
    const pressed = vi.fn()
    engine.addSystem('fixed-step', () => button.isPressed('a') && pressed())
    start(engine)
    engine.pause()
    button.press('a')
    nextFrame()
    button.release('a')
    nextFrame()
    engine.resume()
    for (let i = 0; i < 5; i++)
      nextFrame()
    expect(pressed).not.toHaveBeenCalled()
  })
})

describe('transforms', () => {
  const worldOf = (engine: Engine, id: number): number[] => {
    const { data } = engine.get(Transform)
    return [data.worldX[id], data.worldY[id], data.worldRotation[id], data.worldScaleX[id]].map(value => Math.round(value * 1000) / 1000)
  }

  it('compose from parent to child, whatever the order of creation', () => {
    const engine = new Engine()
    const child = createNode(engine, [Transform({ x: 10, scaleX: 3 })])
    const parent = createNode(engine, [Transform({ x: 100, y: 50, rotation: Math.PI / 2, scaleX: 2 })])
    addChild(engine, engine.rootNode, parent)
    addChild(engine, parent, child)
    engine.step(0)
    expect(worldOf(engine, child)).toEqual([100, 70, 1.571, 6])
  })

  it('go through nodes without a Transform, and work without the root', () => {
    const engine = new Engine()
    const [top, group, leaf] = [createNode(engine, [Transform({ x: 5 })]), createNode(engine), createNode(engine, [Transform({ x: 1 })])]
    addChild(engine, top, group)
    addChild(engine, group, leaf)
    engine.step(0)
    expect(worldOf(engine, leaf)[0]).toBe(6)
  })

  it('follow the graph as it grows', () => {
    const engine = new Engine({ initialCapacity: 2 })
    engine.step(0)
    const nodes = Array.from({ length: 30 }, (_, i) => createNode(engine, [Transform({ x: i })]))
    engine.step(16)
    expect(nodes.map(id => worldOf(engine, id)[0])).toEqual(nodes.map((_, i) => i))
  })

  it('can be set from world values', () => {
    const engine = new Engine()
    const parent = createNode(engine, [Transform({ x: 100, y: 50, rotation: 1, scaleX: 2, scaleY: 0.5 })])
    const child = createNode(engine, [Transform()])
    addChild(engine, parent, child)
    engine.step(0)
    setWorldPosition(engine, child, 12, 34)
    setWorldRotation(engine, child, 0.25)
    engine.step(16)
    expect(worldOf(engine, child).slice(0, 3)).toEqual([12, 34, 0.25])
  })
})

describe('time', () => {
  it('scales the game', () => {
    const engine = new Engine()
    engine.time.scale = 0.5
    engine.step(0)
    engine.step(100)
    expect(engine.time.delta).toBeCloseTo(0.05)
  })

  it('refuses a framerate that would never end', () => {
    expect(() => new Engine({ framerate: 0 })).toThrow(RangeError)
    expect(() => new Engine({ framerate: Number.NaN })).toThrow(RangeError)
    expect(new Engine({ framerate: null }).time.targetFramerate).toBe(60)
  })
})

it('names traits', () => {
  expect(Transform.name).toBe('Transform')
  expect(defineTrait({}).name).toMatch(/^Trait \d+$/)
})
