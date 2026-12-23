import { afterEach, describe, expect, it, vi } from 'vitest'
import { f64, addChild, createNode, defineTrait, destroyNode, Engine, findTrait, i32, InputState, nodeRef, Transform } from '../src'

afterEach(() => vi.restoreAllMocks())

describe('system order', () => {
  function getOrder(engine: Engine): string[] {
    return engine.systems.filter(({ phase }) => phase === 'step').map(({ name }) => name)
  }
  const noop = (): void => {}

  it('follows before and after, whatever the order of the calls', () => {
    const engine = new Engine()
    engine.addSystem('step', noop, { name: 'c', after: 'b' })
    engine.addSystem('step', noop, { name: 'free' })
    engine.addSystem('step', noop, { name: 'b', after: ['a', 'not there'] })
    engine.addSystem('step', noop, { name: 'a', before: 'free' })
    expect(getOrder(engine)).toEqual(['a', 'free', 'b', 'c'])
  })

  it('keeps the order of the calls otherwise', () => {
    const engine = new Engine()
    for (const name of ['3', '1', '2'])
      engine.addSystem('step', noop, { name })
    expect(getOrder(engine)).toEqual(['3', '1', '2'])
  })

  it('refuses a cycle and leaves the systems as they were', () => {
    const engine = new Engine()
    engine.addSystem('step', noop, { name: 'a', after: 'b' })
    expect(() => engine.addSystem('step', noop, { name: 'b', after: 'a' })).toThrow('nothing can run first')
    expect(getOrder(engine)).toEqual(['a'])
  })
})

describe('plugins', () => {
  it('needs the plugins it requires', () => {
    const engine = new Engine()
    const actions = { id: 'actions', requires: ['keyboard'], install: vi.fn() }
    expect(() => engine.use(actions)).toThrow('Plugin actions needs keyboard')
    engine.use({ id: 'keyboard', install: () => {} }).use(actions)
    expect(actions.install).toHaveBeenCalledOnce()
    expect(() => engine.uninstall('keyboard')).toThrow('actions needs it')
  })

  it('removes everything it has added, last first', () => {
    const engine = new Engine()
    const Tag = defineTrait({})
    const calls: string[] = []
    engine.use({
      id: 'test',
      install(engine) {
        engine.addSystem('step', () => calls.push('system'))
        engine.on('nodeCreated', () => calls.push('event'))
        engine.get(Tag).onAdd(() => calls.push('hook'))
        return () => calls.push('cleanup')
      },
    })
    createNode(engine, [Tag()])
    engine.step(0)
    expect(calls).toEqual(['event', 'hook', 'system'])

    calls.length = 0
    engine.uninstall('test')
    createNode(engine, [Tag()])
    engine.step(16)
    expect(calls).toEqual(['cleanup'])
    expect(engine.hasPlugin('test')).toBe(false)
  })

  it('is not left half installed when it fails', () => {
    const engine = new Engine()
    const count = engine.systems.length
    expect(() => engine.use({
      id: 'broken',
      install(engine) {
        engine.addSystem('step', () => {})
        throw new Error('no')
      },
    })).toThrow('no')
    expect(engine.systems).toHaveLength(count)
    expect(engine.hasPlugin('broken')).toBe(false)
  })

  it('cleans up when the engine is destroyed, even after a failure', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const engine = new Engine()
    const cleanup = vi.fn()
    engine.use({ id: 'a', install: () => cleanup })
    engine.use({ id: 'b', requires: ['a'], install: () => () => {
      throw new Error('no')
    } })
    engine.destroy()
    expect(cleanup).toHaveBeenCalledOnce()
  })
})

describe('smooth motion', () => {
  /** A node moved by 10 in each fixed step, and where it is drawn. */
  function setup(options = {}) {
    const engine = new Engine(options)
    const node = createNode(engine, [Transform()])
    const { data } = engine.get(Transform)
    const drawn: number[] = []
    const mover = engine.addSystem('fixed-step', () => {
      data.x[node] += 10
    })
    engine.addSystem('render', () => drawn.push(Math.round(data.worldX[node] * 100) / 100))
    const run = (frames: number, hz: number): void => {
      for (let i = 0; i < frames; i++)
        engine.step(i * 1000 / hz)
    }
    return { engine, node, data, drawn, mover, run }
  }

  it('moves by the same amount on each frame of a fast display', () => {
    const { drawn, run } = setup()
    run(48, 240)
    const moves = drawn.slice(8).map((x, i, all) => i > 0 ? x - all[i - 1] : 2.5)
    for (const move of moves)
      expect(move).toBeCloseTo(2.5, 1)
  })

  it('only changes what is drawn', () => {
    const { engine, node, data, run } = setup()
    run(10, 240)
    expect(data.x[node] % 10).toBe(0)
    expect(data.worldX[node]).toBe(data.x[node])
    engine.pause()
    expect(data.x[node]).toBe(20)
  })

  it('moves children with their parent', () => {
    const { engine, node, data, run } = setup()
    const child = createNode(engine, [Transform({ x: 5 })])
    addChild(engine, node, child)
    const gaps: number[] = []
    engine.addSystem('render', () => gaps.push(data.worldX[child] - data.worldX[node]))
    run(20, 144)
    for (const gap of gaps)
      expect(gap).toBeCloseTo(5)
  })

  it('shows a node where it appears and after a teleport', () => {
    const { engine, data, drawn, node, mover, run } = setup()
    run(10, 240)
    mover.enabled = false
    engine.addSystem('fixed-step', () => {
      if (data.x[node] < 1000) {
        data.x[node] = 1000
        engine.snap(node)
        const spawned = createNode(engine, [Transform({ x: 500 })])
        engine.addSystem('render', () => expect(data.worldX[spawned]).toBe(500))
      }
    })
    drawn.length = 0
    for (let i = 10; i < 20; i++)
      engine.step(i * 1000 / 240)
    expect(drawn.every(x => x <= 20 || x === 1000)).toBe(true)
    expect(drawn.at(-1)).toBe(1000)
  })

  it('leaves what moves at the frame rate, and what a render system changes', () => {
    const { engine, data, drawn, node, mover } = setup()
    mover.enabled = false
    engine.addSystem('step', () => {
      data.x[node] += 1
    })
    for (let i = 0; i < 5; i++)
      engine.step(i * 4)
    expect(drawn).toEqual([1, 2, 3, 4, 5])

    mover.enabled = true
    engine.addSystem('render', () => {
      data.x[node] = -1
    })
    engine.step(40)
    engine.step(60)
    expect(data.x[node]).toBe(-1)
  })

  it('turns the short way around', () => {
    const { engine, data, node, mover } = setup()
    mover.enabled = false
    data.rotation[node] = 3
    let isTurned = false
    engine.addSystem('fixed-step', () => {
      data.rotation[node] = isTurned ? data.rotation[node] : -3
      isTurned = true
    })
    const drawn: number[] = []
    engine.addSystem('render', () => drawn.push(data.worldRotation[node]))
    engine.step(0)
    engine.step(25)
    expect(Math.abs(drawn[1])).toBeGreaterThanOrEqual(3)
  })

  it('survives a graph that grows and nodes destroyed while drawing', () => {
    const { engine, node, data, run } = setup({ initialCapacity: 4 })
    const others = Array.from({ length: 50 }, () => createNode(engine, [Transform({ x: 7 })]))
    const system = engine.addSystem('render', () => {
      destroyNode(engine, others.pop()!)
      createNode(engine, [Transform({ x: 9 })])
    })
    run(30, 144)
    expect(system.enabled).toBe(true)
    expect(data.x[node]).toBe(engine.get(Transform).data.x[node])
    expect(others.every(id => engine.get(Transform).data.x[id] === 7)).toBe(true)
  })

  it('goes on when nodes without a Transform make the graph grow during a step', () => {
    const { engine, data, node, drawn } = setup({ initialCapacity: 4 })
    engine.addSystem('fixed-step', () => createNode(engine))
    for (let i = 0; i < 40; i++)
      engine.step(i * 1000 / 60 + 8)
    expect(engine.graph.maxNodes).toBeGreaterThan(4)
    expect(data.x[node]).toBeGreaterThan(100)
    // One step behind at most: the values from before the graph has grown are still there.
    expect(drawn.every((x, i) => i === 0 || (x >= drawn[i - 1] && x - drawn[i - 1] <= 20))).toBe(true)
  })

  it('smooths every field, and gives all of them back', () => {
    const { engine, data, node, mover } = setup()
    mover.enabled = false
    const child = createNode(engine, [Transform({ x: 1, scaleX: 3 })])
    addChild(engine, node, child)
    engine.addSystem('fixed-step', () => {
      data.y[node] += 8
      data.rotation[node] += 1
      data.scaleX[node] *= 2
      data.scaleY[node] *= 4
    })
    const read = (id: number): number[] => [data.x[id], data.y[id], data.rotation[id], data.scaleX[id], data.scaleY[id], data.worldX[id], data.worldY[id], data.worldRotation[id], data.worldScaleX[id], data.worldScaleY[id]]
    let shown: number[] = []
    engine.addSystem('render', () => shown = [...read(node), ...read(child)])
    engine.step(0)
    engine.step(1000 / 60)
    engine.step(1000 / 40)
    const alpha = engine.time.alpha
    const [y, rotation, scaleX, scaleY] = [8 * alpha, alpha, 1 + alpha, 1 + 3 * alpha]
    const expected = [
      ...[0, y, rotation, scaleX, scaleY],
      ...[0, y, rotation, scaleX, scaleY],
      ...[1, 0, 0, 3, 1],
      ...[scaleX * Math.cos(rotation), y + scaleX * Math.sin(rotation), rotation, scaleX * 3, scaleY],
    ]
    expect(alpha).toBeGreaterThan(0)
    expect(shown).toHaveLength(expected.length)
    shown.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 4))

    const real = [...read(node), ...read(child)]
    expect(real.slice(0, 10)).toEqual([0, 8, 1, 2, 4, 0, 8, 1, 2, 4])
    engine.updateWorldTransforms()
    expect([...read(node), ...read(child)]).toEqual(real)
  })

  it('gives back the world transforms that a render system computes again', () => {
    const { engine, data } = setup()
    const still = createNode(engine, [Transform({ x: 5 })])
    engine.addSystem('render', () => {
      data.x[still] += 1
      engine.updateWorldTransforms()
    })
    engine.step(0)
    engine.step(25)
    expect([data.x[still], data.worldX[still]]).toEqual([7, 6])
  })

  it('forgets a node that is destroyed after the step, and the one that takes its ID', () => {
    const { engine, data, node, drawn, mover } = setup()
    engine.step(0)
    engine.addSystem('step', () => {
      if (!mover.enabled)
        return
      mover.enabled = false
      destroyNode(engine, node)
    })
    engine.step(25)
    const next = createNode(engine, [Transform({ x: 300 })])
    expect(next).toBe(node)
    drawn.length = 0
    engine.step(28)
    engine.step(60)
    expect(drawn).toEqual([300, 300])
    expect(data.x[next]).toBe(300)
  })

  it('smooths the fields that a trait names, and only these', () => {
    const Turret = defineTrait({ angle: 0, recoil: f64(), shots: 0 }, { interpolate: { angle: 'angle', recoil: 'number' } })
    const engine = new Engine({ initialCapacity: 2 })
    // The trait is used first by a plugin that is then removed.
    engine.use({ id: 'turrets', install: engine => void engine.get(Turret) })
    engine.uninstall('turrets')
    const node = createNode(engine, [Turret({ angle: 3, recoil: 0.1 })])
    createNode(engine, [Turret()])
    const { data } = engine.get(Turret)
    engine.addSystem('fixed-step', () => {
      data.angle[node] = data.angle[node] > 0 ? -3 : 3
      data.recoil[node] += 0.1
      data.shots[node] += 1
    })
    let shown: number[] = []
    engine.addSystem('render', () => shown = [data.angle[node], data.recoil[node], data.shots[node]])
    engine.step(0)
    engine.step(25)
    const { alpha } = engine.time
    // The short way around: through PI and not through 0.
    expect(shown[0]).toBeCloseTo(3 + (Math.PI * 2 - 6) * alpha, 5)
    expect(shown[1]).toBeCloseTo(0.1 + 0.1 * alpha, 10)
    expect(shown[2]).toBe(1)
    expect([data.angle[node], data.recoil[node]]).toEqual([-3, 0.2])

    engine.step(1000 / 60 * 2 + 1)
    data.recoil[node] = 5
    engine.snap(node)
    engine.step(1000 / 60 * 2 + 2)
    expect(shown[1]).toBe(5)
  })

  it('smooths a move while another field changes on each frame', () => {
    const { engine, data, node, drawn } = setup()
    engine.addSystem('step', () => void (data.rotation[node] += 0.5))
    const turns: number[] = []
    engine.addSystem('render', () => void turns.push(data.rotation[node]))
    for (let i = 0; i < 9; i++)
      engine.step(i * 1000 / 240)
    expect(new Set(drawn).size).toBeGreaterThan(4)
    expect(turns).toEqual(turns.map((_, i) => (i + 1) / 2))
    expect(data.rotation[node]).toBe(4.5)
    expect(data.x[node] % 10).toBe(0)
  })

  it('refuses to smooth what is not a decimal number', () => {
    for (const field of [false, 'a', i32(), nodeRef()])
      expect(() => defineTrait({ field }, { name: 'Door', interpolate: { field: 'number' } })).toThrow('Cannot interpolate field in Door')
  })

  it('can be turned off', () => {
    const { drawn, run } = setup({ interpolate: false })
    run(20, 240)
    expect(drawn.every(x => x % 10 === 0)).toBe(true)
  })
})

describe('trait metadata', () => {
  it('finds a trait by name and knows which fields hold nodes', () => {
    const Homing = defineTrait({ target: nodeRef(), speed: 1 }, { name: 'Homing', transient: ['speed'] })
    expect(findTrait('Homing')).toBe(Homing)
    expect(findTrait('nope')).toBeUndefined()
    expect(Homing.columns.map(({ isNodeRef }) => isNodeRef)).toEqual([true, false])
    expect(Homing.transient).toEqual(['speed'])
  })
})

describe('node creation', () => {
  it('keeps the values of a trait that another one adds, in any order', () => {
    const Speed = defineTrait({ x: 0 })
    const Body = defineTrait({ mass: 1 }, { autoAdd: [Speed] })
    const engine = new Engine()
    for (const traits of [[Body(), Speed({ x: 5 })], [Speed({ x: 5 }), Body()]])
      expect(engine.get(Speed).data.x[createNode(engine, traits)]).toBe(5)
  })

  it('leaves no node behind when a listener fails', () => {
    const engine = new Engine()
    const count = engine.graph.activeNodeCount
    engine.on('nodeCreated', () => {
      throw new Error('no')
    })
    expect(() => createNode(engine)).toThrow('no')
    expect(engine.graph.activeNodeCount).toBe(count)
  })
})

describe('input while paused', () => {
  it('does not give the press that resumes the game to its next step', () => {
    const engine = new Engine()
    const keys = new InputState<string>(engine, { name: 'keys' })
    const presses: string[] = []
    engine.addSystem('render', () => {
      if (engine.isPaused && keys.isPressed('Escape'))
        engine.resume()
    })
    engine.addSystem('fixed-step', () => {
      if (keys.isPressed('Escape'))
        presses.push('Escape')
    })
    engine.pause()
    engine.step(0)
    keys.press('Escape')
    engine.step(20)
    expect(engine.isPaused).toBe(false)
    engine.step(40)
    engine.step(60)
    expect(presses).toEqual([])
    expect(keys.isDown('Escape')).toBe(true)
  })
})
