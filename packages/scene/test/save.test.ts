import type { NodeId } from '@ineka/engine'
import type { SceneData } from '../src'
import { addChild, addTrait, createNode, defineTrait, destroyNode, Engine, f64, getChildren, getNodeRef, i32, Name, NO_NODE, nodeRef, removeTrait, resolveNodeRef, Transform } from '@ineka/engine'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadScene, saveScene } from '../src'

class Sprite {}

const Stats = defineTrait({
  speed: 0.1,
  score: i32(5),
  time: f64(0),
  isAlive: true,
  title: 'none',
  path: [[0, 0]] as number[][],
  bag: { gold: 1, items: [] as string[] } as Record<string, unknown>,
  seen: new Map<string, number>(),
  sprite: null as Sprite | null,
}, { name: 'Stats' })
const Homing = defineTrait({ target: nodeRef() }, { name: 'Homing' })
const Velocity = defineTrait({ x: 0, y: 0 }, { name: 'Velocity' })
const Body = defineTrait({ mass: 1 }, { name: 'Body', autoAdd: [Velocity], requires: [Transform] })
const Live = defineTrait({ a: 1 }, { name: 'Live', transient: true })

afterEach(() => vi.restoreAllMocks())

/** Through real JSON, as a file would do. */
function toFile(data: SceneData): SceneData {
  return JSON.parse(JSON.stringify(data))
}

/** Everything that can be seen of the trees, without IDs. */
function describeTree(engine: Engine, nodes: NodeId[]): unknown {
  const order: NodeId[] = []
  for (const node of nodes)
    engine.graph.cascade(node, id => order.push(id))
  return order.map(id => ({
    parent: order.indexOf(engine.graph.parent[id]),
    traits: Object.fromEntries([...engine.traits].filter(trait => trait.hasNode(id)).map(trait => [trait.def.name, Object.fromEntries(trait.def.columns.map(({ key, isNodeRef }) => {
      const value = trait.data[key][id]
      return [key, isNodeRef ? order.indexOf(resolveNodeRef(engine, value)) : value]
    }))]).sort()),
  }))
}

describe('saveScene and loadScene', () => {
  it('gives back the same nodes, values, order and references', () => {
    const engine = new Engine({ initialCapacity: 8 })
    // So that IDs do not start in order.
    const junk = Array.from({ length: 6 }, () => createNode(engine))
    for (const node of junk)
      destroyNode(engine, node)

    const ship = createNode(engine, [Transform({ x: 0.1, y: 1 / 3, rotation: -Math.PI }), Name({ value: 'Ship' })])
    const gun = createNode(engine, [Transform({ scaleX: -2 }), Homing()])
    const shield = createNode(engine, [Stats({
      speed: 1e-10,
      score: -2147483648,
      time: 0.1 + 0.2,
      isAlive: false,
      title: '"é\n',
      path: [[1, 2], [], [0.1]],
      bag: { 'deep': { list: [null, { a: true }] }, '': 0 },
    }), Homing({ target: getNodeRef(engine, gun) })])
    const inner = createNode(engine, [Body({ mass: Infinity }), Transform(), Homing({ target: getNodeRef(engine, ship) })].reverse())
    addChild(engine, ship, shield)
    addChild(engine, ship, gun)
    addChild(engine, gun, inner)
    addChild(engine, gun, createNode(engine))
    addChild(engine, engine.rootNode, ship)
    engine.get(Homing).data.target[gun] = getNodeRef(engine, inner)

    const data = toFile(saveScene(engine, ship))
    const copies = loadScene(engine, data)
    expect(copies).toHaveLength(1)
    expect(describeTree(engine, copies)).toEqual(describeTree(engine, [ship]))
    expect(engine.graph.parent[copies[0]]).toBe(engine.rootNode)

    const other = new Engine({ initialCapacity: 1 })
    const loaded = loadScene(other, data)
    expect(describeTree(other, loaded)).toEqual(describeTree(engine, [ship]))
    expect(toFile(saveScene(other))).toEqual(data)
  })

  it('writes only what differs, in a readable way', () => {
    const engine = new Engine()
    const node = createNode(engine, [Transform({ x: 0.1 }), Stats(), Live(), Homing()])
    engine.get(Transform).data.worldX[node] = 7
    expect(saveScene(engine, node)).toEqual({ version: 1, nodes: [{ traits: { Transform: { x: 0.1 }, Stats: {}, Homing: {} } }] })
  })

  it('saves the whole game without a root, nodes without a parent included', () => {
    const engine = new Engine()
    const free = createNode(engine, [Name({ value: 'free' })])
    const names = ['b', 'a'].map((value) => {
      const node = createNode(engine, [Name({ value })])
      addChild(engine, engine.rootNode, node)
      return value
    })
    addChild(engine, free, createNode(engine))
    const other = new Engine()
    loadScene(other, saveScene(engine))
    expect(getChildren(other, other.rootNode).map(id => other.get(Name).data.value[id])).toEqual([...names, 'free'])
  })

  it('never shares arrays and objects', () => {
    const engine = new Engine()
    const node = createNode(engine, [Stats({ path: [[1]], bag: { items: ['key'] } })])
    const data = saveScene(engine, node)
    const [a] = loadScene(engine, data)
    const [b] = loadScene(engine, data)
    const { path, bag } = engine.get(Stats).data
    path[node][0].push(2)
    ;(bag[a].items as string[]).push('sword')
    path[a].push([3])
    expect([path[b], bag[b]]).toEqual([[[1]], { items: ['key'] }])
    expect(data.nodes[0].traits!.Stats).toEqual({ path: [[1]], bag: { items: ['key'] } })
  })

  it('empties the references to other nodes and to destroyed ones', () => {
    const engine = new Engine()
    const outside = createNode(engine)
    const gone = createNode(engine)
    const parent = createNode(engine, [Homing({ target: getNodeRef(engine, outside) })])
    const child = createNode(engine, [Homing({ target: getNodeRef(engine, gone) })])
    addChild(engine, parent, child)
    destroyNode(engine, gone)
    createNode(engine)
    const [copy] = loadScene(engine, saveScene(engine, parent))
    const { target } = engine.get(Homing).data
    expect([target[copy], target[getChildren(engine, copy)[0]]]).toEqual([NO_NODE, NO_NODE])
  })

  it('gives back the nodes that a game keeps outside of its traits', () => {
    const engine = new Engine()
    const [base, turret, target] = [createNode(engine, [Transform()]), createNode(engine, [Homing()]), createNode(engine, [Transform({ x: 7 })])]
    addChild(engine, base, turret)
    engine.get(Homing).data.target[turret] = getNodeRef(engine, target)
    const data = toFile(saveScene(engine, engine.rootNode, { keepIds: true }))
    const squad = [target, turret]
    for (const node of [base, target])
      destroyNode(engine, node)
    // Takes one of the old IDs.
    createNode(engine)

    const nodes = new Map<number, NodeId>()
    const top = loadScene(engine, data, { onNode: (node, savedId) => nodes.set(savedId, node) })
    const [newTarget, newTurret] = squad.map(id => nodes.get(id)!)
    expect(nodes.size).toBe(3)
    expect(top).toEqual([nodes.get(base), newTarget])
    expect(engine.graph.parent[newTurret]).toBe(nodes.get(base))
    expect(engine.get(Transform).data.x[newTarget]).toBe(7)
    expect(resolveNodeRef(engine, engine.get(Homing).data.target[newTurret])).toBe(newTarget)
    // Without the option, only what a reference needs has an ID.
    const seen: number[] = []
    loadScene(engine, saveScene(engine, newTurret), { onNode: (_, savedId) => seen.push(savedId) })
    expect(seen).toEqual([])
  })

  it('does not change the game', () => {
    const engine = new Engine()
    const node = createNode(engine, [Transform({ x: 3 }), Stats(), Homing()])
    engine.get(Homing).data.target[node] = getNodeRef(engine, node)
    const before = describeTree(engine, [node])
    const traits = [...engine.traits].length
    const events = vi.fn()
    for (const event of ['nodeCreated', 'nodeDestroyed', 'nodeAttached', 'nodeDetached'] as const)
      engine.on(event, events)
    saveScene(engine)
    expect(describeTree(engine, [node])).toEqual(before)
    expect([...engine.traits].length).toBe(traits)
    expect(engine.graph.activeNodeCount).toBe(2)
    expect(events).not.toHaveBeenCalled()
  })

  it('reports once what it cannot save, and saves the rest', () => {
    const engine = new Engine()
    const Unnamed = defineTrait({ x: 1 })
    const loop: Record<string, unknown> = {}
    loop.self = loop
    for (let i = 0; i < 3; i++)
      createNode(engine, [Unnamed(), Stats({ score: 1, sprite: new Sprite(), bag: loop, path: [[Number.NaN]], seen: new Map([['a', 1]]) })])
    const onWarnings = vi.fn()
    const data = saveScene(engine, undefined, { onWarnings })
    expect(data.nodes).toEqual(Array.from({ length: 3 }).fill({ traits: { Stats: { score: 1 } } }))
    const warnings: string[] = onWarnings.mock.calls[0][0]
    expect(warnings).toHaveLength(5)
    expect(warnings.join('\n')).toMatch(/Trait \d+: it has no name of its own/)
    expect(warnings.join('\n')).toContain('Stats.sprite: JSON cannot hold an instance of Sprite')
    expect(warnings.join('\n')).toContain('Stats.bag: JSON cannot hold an object that contains itself')

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    saveScene(engine)
    expect(warn).toHaveBeenCalledOnce()
  })

  it('keeps a trait away when it was removed from a node', () => {
    const engine = new Engine()
    const node = createNode(engine, [Transform(), Body(), Velocity({ x: 1 })])
    removeTrait(engine, node, Velocity)
    const data = toFile(saveScene(engine, node))
    const [copy] = loadScene(engine, data)
    expect([engine.has(copy, Body), engine.has(copy, Velocity)]).toEqual([true, false])
  })
})

describe('loading', () => {
  const load = (traits: Record<string, any>, engine = new Engine()): [Engine, NodeId] =>
    [engine, loadScene(engine, { version: 1, nodes: [{ traits }] })[0]]

  it('adds traits in the right order, whatever the one of the data', () => {
    const seen: number[] = []
    const engine = new Engine()
    engine.get(Body).onAdd(id => seen.push(engine.get(Velocity).data.x[id], engine.get(Transform).data.x[id]))
    load({ Body: {}, Velocity: { x: 5 }, Transform: { x: 6 } }, engine)
    expect(seen).toEqual([5, 6])
  })

  it('keeps the values of traits that add each other, or that a hook adds', () => {
    const autoAdd: any[] = []
    const A = defineTrait({ v: 1 }, { name: 'A', autoAdd })
    const B = defineTrait({ v: 1, list: [1] }, { name: 'B', autoAdd: [A] })
    autoAdd.push(B)
    const engine = new Engine()
    engine.get(Stats).onAdd(id => addTrait(engine, id, Homing, {}))
    engine.get(Stats).onAdd(id => addTrait(engine, id, Velocity, { x: 9, y: 9 }))
    const [, node] = load({ Stats: {}, A: { v: 2 }, B: { v: 3, list: [2] }, Velocity: { x: 4 } }, engine)
    expect([engine.get(A).data.v[node], engine.get(B).data.v[node], engine.get(B).data.list[node]]).toEqual([2, 3, [2]])
    expect([engine.get(Velocity).data.x[node], engine.get(Velocity).data.y[node]]).toEqual([4, 0])
  })

  it('accepts older data: unknown and missing fields, missing required traits', () => {
    const [engine, node] = load({ Body: { density: 4 }, Live: { a: 4 }, Transform: { worldX: 4 } })
    expect(engine.get(Body).data.mass[node]).toBe(1)
    expect(engine.get(Transform).data.worldX[node]).toBe(0)
    expect(engine.has(node, Live)).toBe(false)
    const [other, second] = load({ Body: {} })
    expect(other.has(second, Transform)).toBe(true)
  })

  it('lists all the problems and creates nothing', () => {
    const engine = new Engine()
    const created = vi.fn()
    engine.on('nodeCreated', created)
    expect(() => loadScene(engine, { version: 1, nodes: [{}, { traits: { Nope: {}, Stats: { score: 'a', isAlive: 3 } }, children: [{ traits: { Gone: {} } }] }] }))
      .toThrow(/Unknown trait Nope: import the package[\s\S]*Stats.score must be a number[\s\S]*Stats.isAlive must be true or false[\s\S]*Unknown trait Gone/)
    expect(() => loadScene(engine, { version: 2, nodes: [] })).toThrow('update @ineka/scene')
    expect(() => loadScene(engine, null as any)).toThrow('not a saved scene')
    expect(created).not.toHaveBeenCalled()
  })

  it('leaves nothing behind when a hook fails halfway', () => {
    const engine = new Engine()
    const nodes = Array.from({ length: 5 }, (_, i) => ({ traits: { Stats: { score: i }, Transform: {} }, children: [{ traits: { Transform: {} } }] }))
    const query = engine.query(Transform)
    const alive = new Set<NodeId>()
    engine.get(Stats).onAdd((id) => {
      if (engine.get(Stats).data.score[id] === 3)
        throw new Error('no texture')
      alive.add(id)
    })
    engine.get(Stats).onRemove(id => alive.delete(id))
    expect(() => loadScene(engine, { version: 1, nodes })).toThrow('no texture')
    expect([engine.graph.activeNodeCount, query.activeNodeCount, alive.size]).toEqual([1, 0, 0])
    expect(engine.graph.firstChild[engine.rootNode]).toBe(NO_NODE)
  })

  it('attaches to a parent, and refuses one that is gone', () => {
    const engine = new Engine()
    const parent = createNode(engine)
    const data: SceneData = { version: 1, nodes: [{}, {}] }
    expect(loadScene(engine, data, { parent })).toEqual(getChildren(engine, parent))
    destroyNode(engine, parent)
    expect(() => loadScene(engine, data, { parent })).toThrow('has been destroyed')
    expect(() => saveScene(engine, parent)).toThrow('has been destroyed')
  })

  it('does not let data change the prototype of objects', () => {
    const [engine, node] = load({ Stats: { bag: JSON.parse('{"__proto__":{"admin":true}}') } })
    expect((engine.get(Stats).data.bag[node] as any).admin).toBeUndefined()
  })
})

it('tells which fields of the data do not exist', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  loadScene(new Engine(), { version: 1, nodes: [{ traits: { Transform: { x: 1, rotatoin: 2, other: 3 } } }] })
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn.mock.calls[0][0]).toContain('Transform.rotatoin: did you mean rotation?')
  expect(warn.mock.calls[0][0]).toContain('- Transform.other')
})
