import { addChild, createNode, defineTrait, Engine, getChildren, getNodeRef, nodeRef, resolveNodeRef, Transform } from '@ineka/engine'
import { describe, expect, it, vi } from 'vitest'
import { definePrefab, saveScene, spawnPrefab } from '../src'

class Sprite {}

const Render = defineTrait({ sprite: null as Sprite | null, tags: [] as string[] }, { name: 'PrefabRender', requires: [Transform] })
const Health = defineTrait({ value: 10, max: 10 }, { name: 'PrefabHealth' })
const Homing = defineTrait({ target: nodeRef() }, { name: 'PrefabHoming' })

describe('prefabs from code', () => {
  const Bullet = definePrefab({ traits: () => [Render({ sprite: new Sprite(), tags: ['bullet'] }), Transform({ x: 1, scaleX: 3 })] })

  it('creates nodes that share nothing', () => {
    const engine = new Engine()
    const [a, b] = [spawnPrefab(engine, Bullet), spawnPrefab(engine, Bullet)]
    const { sprite, tags } = engine.get(Render).data
    expect(sprite[a]).toBeInstanceOf(Sprite)
    expect(sprite[a]).not.toBe(sprite[b])
    expect(tags[a]).not.toBe(tags[b])
    expect(getChildren(engine, engine.rootNode)).toEqual([a, b])
  })

  it('changes fields and adds traits for one node, before the hooks see it', () => {
    const engine = new Engine()
    const seen: number[] = []
    engine.get(Transform).onAdd(id => seen.push(engine.get(Transform).data.x[id]))
    const parent = createNode(engine)
    const custom = vi.fn()
    const node = spawnPrefab(engine, Bullet, [Transform({ x: 50 }), Health({ value: 2 }), custom], { parent })
    const { x, scaleX } = engine.get(Transform).data
    expect([x[node], scaleX[node], engine.get(Health).data.value[node]]).toEqual([50, 3, 2])
    expect(seen).toEqual([50])
    expect(custom).toHaveBeenCalledWith(engine, node)
    expect(getChildren(engine, parent)).toEqual([node])
    expect(engine.get(Transform).data.x[spawnPrefab(engine, Bullet)]).toBe(1)
  })

  it('nests, and makes variants', () => {
    const engine = new Engine()
    const Gun = definePrefab({ traits: () => [Transform({ x: 5, y: 5 })], children: [Bullet] })
    const Tank = definePrefab({
      traits: () => [Transform(), Health()],
      children: [Gun, definePrefab({ from: Gun, traits: () => [Transform({ x: -5 })] })],
    })
    const Boss = definePrefab({ from: Tank, traits: () => [Health({ value: 90 })], children: [Bullet] })
    const boss = spawnPrefab(engine, Boss, [Health({ max: 90 })])
    const { x, y } = engine.get(Transform).data
    expect([engine.get(Health).data.value[boss], engine.get(Health).data.max[boss]]).toEqual([90, 90])
    expect(getChildren(engine, boss).map(id => [x[id], y[id], getChildren(engine, id).length])).toEqual([[5, 5, 1], [-5, 5, 1], [1, 0, 0]])
    expect(getChildren(engine, spawnPrefab(engine, Tank))).toHaveLength(2)
  })

  it('leaves nothing behind when it fails', () => {
    const engine = new Engine()
    const Broken = definePrefab({ traits: () => [Transform()], children: [Bullet, definePrefab({ traits: () => {
      throw new Error('no asset')
    } })] })
    expect(() => spawnPrefab(engine, Broken)).toThrow('no asset')
    expect(engine.graph.activeNodeCount).toBe(1)
  })

  it('can be used inside a system, and when the graph grows', () => {
    const engine = new Engine({ initialCapacity: 2 })
    engine.addSystem('step', () => {
      for (let i = 0; i < 10; i++)
        spawnPrefab(engine, Bullet, [Transform({ x: i })])
    }, { name: 'spawn' })
    engine.step(0)
    expect(engine.query(Transform, Render).activeNodeCount).toBe(10)
    expect(getChildren(engine, engine.rootNode).map(id => engine.get(Transform).data.x[id])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })
})

describe('prefabs from saved nodes', () => {
  it('copies values and references, also nested and with changes from code', () => {
    const engine = new Engine()
    const base = createNode(engine, [Transform({ x: 1, y: 2 }), Render({ tags: ['a'] }), Homing()])
    const eye = createNode(engine, [Homing({ target: getNodeRef(engine, base) })])
    addChild(engine, base, eye)
    engine.get(Homing).data.target[base] = getNodeRef(engine, eye)

    const Saved = definePrefab({ from: saveScene(engine, base), traits: () => [Render({ sprite: new Sprite() }), Transform({ y: 3 })] })
    const Pair = definePrefab({ traits: () => [Transform()], children: [Saved, Saved] })
    for (const node of getChildren(engine, spawnPrefab(engine, Pair))) {
      const [child] = getChildren(engine, node)
      const { target } = engine.get(Homing).data
      const { sprite, tags } = engine.get(Render).data
      expect([resolveNodeRef(engine, target[node]), resolveNodeRef(engine, target[child])]).toEqual([child, node])
      expect([engine.get(Transform).data.x[node], engine.get(Transform).data.y[node]]).toEqual([1, 3])
      expect(sprite[node]).toBeInstanceOf(Sprite)
      expect(tags[node]).toEqual(['a'])
      expect(tags[node]).not.toBe(engine.get(Render).data.tags[base])
    }

    const aimed = spawnPrefab(engine, Saved, [Homing({ target: getNodeRef(engine, base) })])
    expect(resolveNodeRef(engine, engine.get(Homing).data.target[aimed])).toBe(base)
  })

  it('needs a single node', () => {
    expect(() => definePrefab({ from: { version: 1, nodes: [{}, {}] } })).toThrow('made from one node')
  })
})
