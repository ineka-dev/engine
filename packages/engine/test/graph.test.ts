import { describe, expect, it } from 'vitest'
import { addChild, createNode, destroyNode, Engine, f64, forEachChild, getChildren, getNodeRef, Graph, NO_NODE, removeChild, resolveNodeRef } from '../src'

/** Walks the links both ways, so that a broken one shows. */
function childrenOf(graph: Graph, parent: number): number[] {
  const forward: number[] = []
  for (let child = graph.firstChild[parent]; child !== NO_NODE; child = graph.nextSibling[child]) {
    expect(graph.parent[child]).toBe(parent)
    forward.push(child)
    if (forward.length > graph.maxNodes)
      throw new Error('The list of children never ends')
  }
  const backward: number[] = []
  for (let child = graph.lastChild[parent]; child !== NO_NODE; child = graph.prevSibling[child])
    backward.push(child)
  expect(backward.reverse()).toEqual(forward)
  return forward
}

describe('hierarchy', () => {
  it('moves a node that already has a parent', () => {
    const graph = new Graph()
    const [a, b, x, y, z] = Array.from({ length: 5 }, () => graph.createNode())
    for (const child of [x, y, z])
      graph.addChild(a, child)

    graph.addChild(b, y)

    expect(childrenOf(graph, a)).toEqual([x, z])
    expect(childrenOf(graph, b)).toEqual([y])
  })

  it('moves a node onto a later sibling', () => {
    const graph = new Graph()
    const [parent, first, last] = Array.from({ length: 3 }, () => graph.createNode())
    graph.addChild(parent, first)
    graph.addChild(parent, last)

    graph.addChild(last, first)

    expect(childrenOf(graph, parent)).toEqual([last])
    expect(childrenOf(graph, last)).toEqual([first])
  })

  it('ignores a child added again to the same parent', () => {
    const graph = new Graph()
    const [parent, a, b] = Array.from({ length: 3 }, () => graph.createNode())
    graph.addChild(parent, a)
    graph.addChild(parent, b)
    graph.addChild(parent, b)
    graph.addChild(parent, a)
    expect(childrenOf(graph, parent)).toEqual([a, b])
  })

  it('refuses cycles', () => {
    const graph = new Graph()
    const [a, b, c] = Array.from({ length: 3 }, () => graph.createNode())
    graph.addChild(a, b)
    graph.addChild(b, c)
    expect(() => graph.addChild(c, a)).toThrow(/descendant/)
    expect(() => graph.addChild(a, a)).toThrow(/itself/)
    expect(childrenOf(graph, a)).toEqual([b])
  })

  it('refuses to remove a child from the wrong parent', () => {
    const graph = new Graph()
    const [a, b, child, other] = Array.from({ length: 4 }, () => graph.createNode())
    graph.addChild(a, child)
    graph.addChild(b, other)
    expect(() => graph.removeChild(b, child)).toThrow(/not a child/)
    expect(childrenOf(graph, a)).toEqual([child])
    expect(childrenOf(graph, b)).toEqual([other])
  })

  it('lets a loop over children detach them', () => {
    const engine = new Engine()
    const children = Array.from({ length: 3 }, () => createNode(engine))
    for (const child of children)
      addChild(engine, engine.rootNode, child)
    forEachChild(engine, engine.rootNode, child => removeChild(engine, engine.rootNode, child))
    expect(getChildren(engine, engine.rootNode)).toEqual([])
  })

  it('stays consistent through random changes', () => {
    const graph = new Graph(8)
    let seed = 1
    const random = (max: number): number => {
      seed = (seed * 16807) % 2147483647
      return seed % max
    }
    let alive: number[] = [graph.createNode()]
    for (let i = 0; i < 3000; i++) {
      const pick = (): number => alive[random(alive.length)]
      const action = random(5)
      if (action < 2 || alive.length < 3) {
        alive.push(graph.createNode())
      }
      else if (action < 4) {
        try {
          graph.addChild(pick(), pick())
        }
        catch {
          // A refused cycle.
        }
      }
      else {
        graph.destroyNode(pick())
        alive = alive.filter(id => graph.isValid(id))
        if (alive.length === 0)
          alive.push(graph.createNode())
      }
    }
    expect(graph.activeNodeCount).toBe(alive.length)
    expect(new Set(alive).size).toBe(alive.length)
    for (const id of alive) {
      for (const child of childrenOf(graph, id))
        expect(graph.isValid(child)).toBe(true)
    }
  })
})

describe('destruction', () => {
  it('gives an ID back only once', () => {
    const graph = new Graph()
    const node = graph.createNode()
    graph.destroyNode(node)
    graph.destroyNode(node)
    expect(graph.activeNodeCount).toBe(0)
    expect(graph.createNode()).not.toBe(graph.createNode())
  })

  it('destroys descendants before their parent', () => {
    const graph = new Graph()
    const [top, child, grandchild, sibling] = Array.from({ length: 4 }, () => graph.createNode())
    graph.addChild(top, child)
    graph.addChild(child, grandchild)
    graph.addChild(top, sibling)
    const order: number[] = []
    graph.onDestroyNode = id => order.push(id)
    graph.destroyNode(top)
    expect(order).toEqual([grandchild, child, sibling, top])
    expect(graph.activeNodeCount).toBe(0)
  })

  it('survives a hierarchy deeper than the call stack', () => {
    const graph = new Graph()
    const top = graph.createNode()
    // Built from the bottom: addChild looks for cycles up to the top.
    let above = top
    for (let i = 0; i < 50000; i++) {
      const next = graph.createNode()
      graph.addChild(next, above)
      above = next
    }
    let visited = 0
    graph.cascade(above, () => visited++)
    expect(visited).toBe(graph.activeNodeCount)
    graph.destroyNode(above)
    expect(graph.activeNodeCount).toBe(0)
  })

  it('lets listeners destroy other nodes of the subtree', () => {
    const graph = new Graph()
    const [top, a, b] = Array.from({ length: 3 }, () => graph.createNode())
    graph.addChild(top, a)
    graph.addChild(top, b)
    const destroyed: number[] = []
    graph.onDestroyNode = (id) => {
      destroyed.push(id)
      graph.destroyNode(b)
      graph.destroyNode(top)
    }
    graph.destroyNode(top)
    expect(destroyed.sort()).toEqual([top, a, b].sort())
    expect(graph.activeNodeCount).toBe(0)
  })

  it('protects the root', () => {
    const engine = new Engine()
    const node = createNode(engine)
    expect(() => destroyNode(engine, engine.rootNode)).toThrow(/root/)
    expect(() => addChild(engine, node, engine.rootNode)).toThrow(/root/)
  })
})

describe('free IDs', () => {
  it('are used again from the lowest one after they are sorted', () => {
    const graph = new Graph(4)
    const build = (): number[] => Array.from({ length: 6 }, () => graph.createNode())
    const first = build()
    for (const node of [3, 0, 5, 1, 4, 2])
      graph.destroyNode(node)
    graph.sortFreeIds()
    expect(build()).toEqual(first)
    expect(graph.createNode()).toBe(6)
  })
})

describe('references', () => {
  it('stop resolving when the ID is used by another node', () => {
    const engine = new Engine()
    const enemy = createNode(engine)
    const ref = getNodeRef(engine, enemy)
    expect(resolveNodeRef(engine, ref)).toBe(enemy)

    destroyNode(engine, enemy)
    const other = createNode(engine)

    expect(other).toBe(enemy)
    expect(resolveNodeRef(engine, ref)).toBe(NO_NODE)
    expect(getNodeRef(engine, other)).not.toBe(ref)
  })

  it('keep their value in a 64-bit field after many generations', () => {
    const graph = new Graph()
    let node = graph.createNode()
    for (let i = 0; i < 100000; i++) {
      graph.destroyNode(node)
      node = graph.createNode()
    }
    const column = new (f64().ArrayType)(1)
    column[0] = graph.getRef(node)
    expect(graph.resolveRef(column[0])).toBe(node)
  })

  it('have an empty value', () => {
    const graph = new Graph()
    expect(graph.getRef(5)).toBe(NO_NODE)
    expect(graph.resolveRef(NO_NODE)).toBe(NO_NODE)
    expect(graph.resolveRef(Number.NaN)).toBe(NO_NODE)
  })
})
