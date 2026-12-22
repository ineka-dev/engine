import type { Query } from '../src'
import { describe, expect, it, vi } from 'vitest'
import { addTrait, createNode, defineSystem, defineTrait, destroyNode, Engine, hasTrait, i32, nodeRef, removeTrait, Transform } from '../src'

const Velocity = defineTrait({ x: 0, y: 0 }, { name: 'Velocity' })

function idsOf(query: Query): number[] {
  return [...query.activeNodes.subarray(0, query.activeNodeCount)].sort((a, b) => a - b)
}

describe('traits', () => {
  it('adds automatic dependencies in both ways to add a trait', () => {
    const Physics = defineTrait({ mass: 1 }, { autoAdd: [Velocity] })
    const engine = new Engine()
    const created = createNode(engine, [Physics()])
    const extended = createNode(engine)
    addTrait(engine, extended, Physics, { mass: 3 })
    expect(hasTrait(engine, created, Velocity)).toBe(true)
    expect(hasTrait(engine, extended, Velocity)).toBe(true)
    expect(engine.get(Physics).data.mass[extended]).toBe(3)
  })

  it('accepts traits that add each other', () => {
    const others: any[] = []
    const A = defineTrait({}, { autoAdd: others })
    const B = defineTrait({}, { autoAdd: [A] })
    others.push(B)
    const engine = new Engine()
    const node = createNode(engine, [A()])
    expect(hasTrait(engine, node, A) && hasTrait(engine, node, B)).toBe(true)
  })

  it('does not depend on the order of the traits', () => {
    const Sprite = defineTrait({}, { requires: [Transform] })
    const engine = new Engine()
    const node = createNode(engine, [Sprite(), Transform({ x: 7 })])
    expect(hasTrait(engine, node, Sprite)).toBe(true)
    expect(engine.get(Transform).data.x[node]).toBe(7)
  })

  it('creates nothing when a required trait is missing', () => {
    const Sprite = defineTrait({}, { name: 'Sprite', requires: [Transform] })
    const engine = new Engine()
    const count = engine.graph.activeNodeCount
    expect(() => createNode(engine, [Velocity(), Sprite()])).toThrow(/Sprite.*Transform/)
    expect(engine.graph.activeNodeCount).toBe(count)
    expect(engine.get(Velocity).activeNodeCount).toBe(0)
  })

  it('refuses a destroyed node', () => {
    const engine = new Engine()
    const node = createNode(engine)
    destroyNode(engine, node)
    expect(() => addTrait(engine, node, Velocity)).toThrow(/destroyed/)
  })

  it('gives each node its own arrays and objects', () => {
    const Bag = defineTrait({ items: [] as string[], stats: { hp: 1, tags: new Set<string>() } })
    const engine = new Engine()
    const [a, b] = [createNode(engine, [Bag()]), createNode(engine, [Bag()])]
    const { items, stats } = engine.get(Bag).data
    items[a].push('sword')
    stats[a].hp = 5
    stats[a].tags.add('x')
    expect(items[b]).toEqual([])
    expect(stats[b]).toEqual({ hp: 1, tags: new Set() })
  })

  it('keeps class instances as they are', () => {
    class Texture {}
    const texture = new Texture()
    const Skin = defineTrait({ texture })
    const engine = new Engine()
    expect(engine.get(Skin).data.texture[createNode(engine, [Skin()])]).toBe(texture)
  })

  it('stores each kind of field in the right array, also after growing', () => {
    const Mixed = defineTrait({ speed: 1.5, big: i32(-1), target: nodeRef(), on: true, label: 'none' })
    const engine = new Engine({ initialCapacity: 2 })
    const first = createNode(engine, [Mixed({ big: 16777217, on: false, label: 'first' })])
    const others = Array.from({ length: 20 }, () => createNode(engine, [Mixed()]))
    const { data } = engine.get(Mixed)
    expect(data.speed).toBeInstanceOf(Float32Array)
    expect(data.big).toBeInstanceOf(Int32Array)
    expect(data.target).toBeInstanceOf(Float64Array)
    expect(data.on).toBeInstanceOf(Uint8Array)
    expect([data.speed[first], data.big[first], data.target[first], data.on[first], data.label[first]]).toEqual([1.5, 16777217, -1, 0, 'first'])
    expect([data.big[others[19]], data.on[others[19]], data.label[others[19]]]).toEqual([-1, 1, 'none'])
  })

  it('tells when a node loses a trait, while its data is still there', () => {
    const Resource = defineTrait({ handle: null as string | null })
    const engine = new Engine()
    const released: (string | null)[] = []
    engine.get(Resource).onRemove(id => released.push(engine.get(Resource).data.handle[id]))
    const [a, b] = [createNode(engine, [Resource({ handle: 'a' })]), createNode(engine, [Resource({ handle: 'b' })])]
    removeTrait(engine, a, Resource)
    destroyNode(engine, b)
    expect(released).toEqual(['a', 'b'])
    expect(engine.get(Resource).data.handle[a]).toBeNull()
  })

  it('allocates nothing to check or remove a trait nobody uses', () => {
    const Unused = defineTrait({})
    const engine = new Engine()
    const node = createNode(engine)
    expect(hasTrait(engine, node, Unused)).toBe(false)
    removeTrait(engine, node, Unused)
    expect([...engine.traits].some(trait => trait.def === Unused)).toBe(false)
  })
})

describe('queries', () => {
  it('follow the traits of each node', () => {
    const engine = new Engine({ initialCapacity: 2 })
    const before = createNode(engine, [Transform(), Velocity()])
    const query = engine.query(Transform, Velocity)
    const after = createNode(engine, [Velocity(), Transform()])
    createNode(engine, [Transform()])
    expect(idsOf(query)).toEqual([before, after])
    removeTrait(engine, before, Velocity)
    expect(idsOf(query)).toEqual([after])
    addTrait(engine, before, Velocity)
    destroyNode(engine, after)
    expect(idsOf(query)).toEqual([before])
    expect(engine.query(Transform, Velocity)).toBe(query)
  })

  it('work with more than 32 traits', () => {
    const many = Array.from({ length: 70 }, () => defineTrait({}))
    const engine = new Engine()
    const low = many[0]
    const high = many[69]
    const query = engine.query(low, high)
    createNode(engine, [low()])
    const both = createNode(engine, [low(), high()])
    createNode(engine, [high()])
    expect(idsOf(query)).toEqual([both])
    removeTrait(engine, both, low)
    expect(idsOf(query)).toEqual([])
  })

  it('match nothing without traits', () => {
    const engine = new Engine()
    createNode(engine, [Velocity()])
    expect(engine.query().activeNodeCount).toBe(0)
  })
})

describe('systems', () => {
  it('visit every node when each one destroys itself', () => {
    const engine = new Engine()
    for (let i = 0; i < 10; i++)
      createNode(engine, [Velocity()])
    let visited = 0
    defineSystem([Velocity], (_, __, id) => {
      visited++
      destroyNode(engine, id)
    })(engine, 0)
    expect(visited).toBe(10)
    expect(engine.query(Velocity).activeNodeCount).toBe(0)
  })

  it('skip nodes destroyed earlier in the loop', () => {
    const engine = new Engine()
    const nodes = Array.from({ length: 4 }, () => createNode(engine, [Velocity()]))
    const visited: number[] = []
    defineSystem([Velocity], (_, __, id) => {
      visited.push(id)
      destroyNode(engine, nodes[2])
    })(engine, 0)
    expect(visited).toEqual([nodes[0], nodes[1], nodes[3]])
  })

  it('visit new nodes from the next run, without reusing IDs in the meantime', () => {
    const engine = new Engine({ initialCapacity: 2 })
    createNode(engine, [Velocity()])
    const visited: number[][] = [[], []]
    let run = 0
    const system = defineSystem([Velocity], (_, __, id) => {
      visited[run].push(id)
      destroyNode(engine, id)
      const spawned = createNode(engine, [Velocity({ x: 9 })])
      expect(spawned).not.toBe(id)
      expect(engine.get(Velocity).data.x[spawned]).toBe(9)
    })
    system(engine, 0)
    run++
    system(engine, 0)
    expect(visited.map(ids => ids.length)).toEqual([1, 1])
  })

  it('see a trait replaced during the loop as still there', () => {
    const engine = new Engine()
    const node = createNode(engine, [Velocity({ x: 1 })])
    engine.batch(() => {
      removeTrait(engine, node, Velocity)
      addTrait(engine, node, Velocity, { x: 2 })
    })
    expect(idsOf(engine.query(Velocity))).toEqual([node])
    expect(engine.get(Velocity).data.x[node]).toBe(2)
  })

  it('can be shared between engines', () => {
    const system = defineSystem([Velocity], (_, __, id, velocity) => {
      velocity.data.x[id]++
    })
    const engines = [new Engine(), new Engine()]
    const nodes = engines.map(engine => createNode(engine, [Velocity()]))
    for (const engine of engines)
      system(engine, 0)
    expect(engines.map((engine, i) => engine.get(Velocity).data.x[nodes[i]])).toEqual([1, 1])
  })

  it('receive their traits in order, whatever their number', () => {
    const traits = Array.from({ length: 5 }, () => defineTrait({}))
    const engine = new Engine()
    createNode(engine, traits.map(trait => trait()))
    for (let count = 1; count <= 5; count++) {
      const callback = vi.fn()
      defineSystem(traits.slice(0, count), callback)(engine, 0)
      expect(callback.mock.calls[0].slice(3).map((instance: any) => instance.def)).toEqual(traits.slice(0, count))
    }
  })
})
