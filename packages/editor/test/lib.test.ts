import type { EngineView } from '@ineka/engine'
import type { SceneNode } from '../src/lib/scene'
import { addChild, createNode, destroyNode, Engine, Name, NO_NODE, Transform } from '@ineka/engine'
import { describe, expect, it, vi } from 'vitest'
import { evaluate } from '../src/lib/evaluate'
import { formatValue } from '../src/lib/format'
import { Profiler } from '../src/lib/profiler'
import { buildScene, getTopmost, groupNodes, MAX_CHILDREN, pickNode } from '../src/lib/scene'
import { editorPlugin } from '../src/stub'

describe('console commands', () => {
  it('returns the value of an expression, including an object literal', () => {
    expect(evaluate('a + 1', { a: 1 })).toBe(2)
    expect(evaluate('{ a: 1 }', {})).toEqual({ a: 1 })
  })

  it('runs statements and returns the last value', () => {
    const target: Record<string, unknown> = {}
    expect(evaluate('const x = 2; target.x = x; x + 1', { target })).toBe(3)
    expect(target.x).toBe(2)
  })

  it('does not run a command twice when it fails', () => {
    const fail = vi.fn(() => {
      throw new SyntaxError('from the game')
    })
    expect(() => evaluate('fail()', { fail })).toThrow('from the game')
    expect(fail).toHaveBeenCalledTimes(1)
  })
})

describe('formatValue', () => {
  it('stays short and never fails', () => {
    const loop: Record<string, unknown> = { name: 'loop' }
    loop.self = loop
    expect(formatValue(loop)).toBe('{ name: "loop", self: { name: "loop", self: Object } }')
    expect(formatValue(new Float32Array(1000))).toContain('980 more')
    expect(formatValue({ get broken() {
      throw new Error('no')
    } })).toBe('[unreadable]')
    expect(formatValue(new Error('no'))).toBe('Error: no')
  })
})

describe('scene', () => {
  it('lists the hierarchy, then the detached nodes', () => {
    const engine = new Engine()
    const player = createNode(engine, [Name({ value: 'Player' })])
    const weapon = createNode(engine)
    const detached = createNode(engine)
    addChild(engine, engine.rootNode, player)
    addChild(engine, player, weapon)

    const [root, other, ...rest] = buildScene(engine)
    expect(root.children.map(node => node.label)).toEqual(['Player'])
    expect(root.children[0].children.map(node => node.id)).toEqual([weapon])
    expect(other.id).toBe(detached)
    expect(rest).toEqual([])
  })

  it('keeps the ancestors of what a filter matches', () => {
    const engine = new Engine()
    const player = createNode(engine, [Name({ value: 'Player' })])
    const weapon = createNode(engine, [Name({ value: 'Sword' })])
    addChild(engine, engine.rootNode, player)
    addChild(engine, player, weapon)
    addChild(engine, engine.rootNode, createNode(engine, [Name({ value: 'Wall' })]))

    const [root] = buildScene(engine, 'sword')
    expect(root.children.map(node => node.label)).toEqual(['Player'])
    expect(root.children[0].children.map(node => node.label)).toEqual(['Sword'])
    expect(buildScene(engine, 'nothing')).toEqual([])
  })

  it('leaves out children past the limit', () => {
    const engine = new Engine()
    for (let i = 0; i < MAX_CHILDREN + 5; i++)
      addChild(engine, engine.rootNode, createNode(engine))
    const [root] = buildScene(engine)
    expect(root.children).toHaveLength(MAX_CHILDREN)
    expect(root.hidden).toBe(5)
  })

  it('gathers siblings of the same name, and keeps the group when one goes', () => {
    const node = (id: number, label: string): SceneNode => ({ id, label, children: [], hidden: 0, isDrawn: false })
    const nodes = [node(1, 'Wall'), ...[2, 3, 4, 5, 6].map(id => node(id, 'Brick')), node(7, 'Ball')]
    const rows = groupNodes(0, nodes)
    expect(rows.map(row => 'nodes' in row ? row.nodes.length : row.id)).toEqual([1, 5, 7])
    const isGroup = (row: (typeof rows)[number]): boolean => 'nodes' in row
    const [before] = rows.filter(isGroup)
    const [after] = groupNodes(0, nodes.filter(({ id }) => id !== 2)).filter(isGroup)
    expect(after).toMatchObject({ key: (before as { key: string }).key })
    expect(groupNodes(0, nodes.slice(0, 4))).toHaveLength(4)
  })

  it('moves descendants only once, with their ancestor', () => {
    const engine = new Engine()
    const [a, b, c, other] = [0, 1, 2, 3].map(() => createNode(engine))
    addChild(engine, a, b)
    addChild(engine, b, c)
    expect(getTopmost(engine, [c, other, a])).toEqual([other, a])
  })

  it('picks the smallest node under the pointer', () => {
    const engine = new Engine()
    const background = createNode(engine, [Transform()])
    const button = createNode(engine, [Transform()])
    engine.context.view = {
      canvas: null as unknown as HTMLCanvasElement,
      width: 100,
      height: 100,
      worldToView: (x, y) => ({ x, y }),
      viewToWorld: (x, y) => ({ x, y }),
      getBounds: id => id === background ? { x: 0, y: 0, width: 100, height: 100 } : { x: 10, y: 10, width: 10, height: 10 },
      setCamera: () => {},
    }
    expect(pickNode(engine, 15, 15, 5)).toBe(button)
    expect(pickNode(engine, 50, 50, 5)).toBe(background)
    destroyNode(engine, background)
    expect(pickNode(engine, 50, 50, 5)).toBe(NO_NODE)
  })
})

describe('profiler', () => {
  it('measures the systems, and nothing once stopped', () => {
    const engine = new Engine()
    const system = engine.addSystem('step', () => {}, { name: 'game' })
    const profiler = new Profiler(engine)
    profiler.start()
    engine.step(0)
    engine.step(16)
    const [timing] = profiler.sample().filter(entry => entry.system === system)
    expect(timing.average).toBeGreaterThanOrEqual(0)
    expect(profiler.frames).toHaveLength(1)

    profiler.stop()
    expect(engine.systemListeners).toEqual([])
    engine.step(32)
    expect(profiler.frames).toHaveLength(1)
  })
})

describe('profiler of the graphics card', () => {
  it('gives the average of the frames that are known, and keeps the last one in the meantime', () => {
    const engine = new Engine()
    const profiler = new Profiler(engine)
    const sample = (): Profiler['graphics'] => {
      profiler.sample()
      return profiler.graphics
    }
    profiler.start()
    expect(sample()).toBeUndefined()
    const { profiler: tell } = engine.graphicsListeners.find(({ passes }) => passes)!

    tell({ total: 10, time: 0, passes: new Map([['shadows', 4]]) })
    tell({ total: 20, time: 16, passes: new Map([['shadows', 2], ['glow', 6]]) })
    const expected = { average: 15, passes: [{ name: 'shadows', average: 3 }, { name: 'glow', average: 3 }] }
    expect(sample()).toEqual(expected)
    expect(sample()).toEqual(expected)

    tell(null)
    expect(sample()).toBeNull()
    profiler.stop()
    expect(engine.graphicsListeners).toEqual([])
  })
})

describe('profiler of what is drawn', () => {
  it('counts one frame from time to time, outside of the times of the systems, and lets go of the game', () => {
    const engine = new Engine()
    const gl = { TRIANGLES: 4, drawElements(..._: number[]) {}, getExtension: () => null }
    const own = Object.getOwnPropertyDescriptors(gl)
    engine.context.view = { canvas: { getContext: () => gl } } as unknown as EngineView
    engine.addSystem('render', () => gl.drawElements(gl.TRIANGLES, 30), { name: 'draw' })
    const profiler = new Profiler(engine)
    profiler.start()
    engine.step(0)
    expect(profiler.sample()).toHaveLength(engine.systems.length)
    profiler.countWork(5000)
    const timings = profiler.sample()
    engine.step(16)
    // The frame that is counted has no times.
    expect(profiler.sample()).toBe(timings)
    profiler.countWork(5016)
    expect(profiler.work).toMatchObject({ frames: 1, drawCalls: 1, triangles: 10 })
    engine.step(32)
    profiler.countWork(5032)
    expect(profiler.sample()).not.toBe(timings)

    // In the middle of a frame that is counted.
    profiler.countWork(6100)
    expect(profiler.getLongFrames()).toEqual([])
    profiler.stop()
    expect(Object.getOwnPropertyDescriptors(gl)).toEqual(own)
    expect([engine.systemListeners, engine.graphicsListeners]).toEqual([[], []])
  })
})

describe('production stub', () => {
  it('leaves the engine untouched', () => {
    const engine = new Engine()
    const systems = engine.systems.length
    engine.use(editorPlugin())
    expect(engine.systems).toHaveLength(systems)
    expect(engine.systemListeners).toEqual([])
  })
})
