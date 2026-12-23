import type { Engine, NodeId } from '@ineka/engine'
import { getChildren, Name, NO_NODE, Transform } from '@ineka/engine'

export interface SceneNode {
  id: NodeId
  label: string
  children: SceneNode[]
  /** Whether the renderer shows something for it. */
  isDrawn: boolean
  /** How many children are left out, see `MAX_CHILDREN`. */
  hidden: number
}

/** More rows than this under one parent would make the page slow, and nobody reads them. */
export const MAX_CHILDREN = 200

/** Rows of the same name in a row, such as the bricks of a level, shown as a single one. */
export interface SceneGroup {
  key: string
  label: string
  nodes: SceneNode[]
}

/** Fewer than this are still easy to read one by one. */
const MIN_GROUP = 4

/** Gathers the nodes without children that follow each other and have the same name. */
export function groupNodes(parent: NodeId, nodes: readonly SceneNode[]): (SceneNode | SceneGroup)[] {
  const rows: (SceneNode | SceneGroup)[] = []
  const counts = new Map<string, number>()
  for (let start = 0; start < nodes.length;) {
    const { label } = nodes[start]
    let end = start
    while (end < nodes.length && nodes[end].label === label && nodes[end].children.length === 0)
      end++

    if (end - start >= MIN_GROUP) {
      // Not from the IDs: the group has to stay open when its first node is destroyed.
      const index = counts.get(label) ?? 0
      counts.set(label, index + 1)
      rows.push({ key: `group-${parent}-${label}-${index}`, label, nodes: nodes.slice(start, end) })
      start = end
    }
    else {
      end = Math.max(end, start + 1)
      rows.push(...nodes.slice(start, end))
      start = end
    }
  }
  return rows
}

export function getNodeName(engine: Engine, id: NodeId): string {
  if (id === engine.rootNode)
    return 'Root'
  return (engine.has(id, Name) && engine.get(Name).data.value[id]) || `Node ${id}`
}

/** The nodes without a parent: the root, then the ones that were never attached or were detached. */
export function getTopNodes(engine: Engine): NodeId[] {
  const { graph, rootNode } = engine
  const detached: NodeId[] = []
  for (let id = 0; id < graph.maxNodes; id++) {
    if (graph.parent[id] === NO_NODE && id !== rootNode && graph.isValid(id))
      detached.push(id)
  }
  return [rootNode, ...detached]
}

/** The hierarchy to show. With a filter, only the matching nodes and their ancestors. */
export function buildScene(engine: Engine, filter: string = ''): SceneNode[] {
  const search = filter.trim().toLowerCase()

  function build(id: NodeId): SceneNode | null {
    const label = getNodeName(engine, id)
    const isMatch = label.toLowerCase().includes(search) || String(id) === search
    const { children, hidden } = buildList(getChildren(engine, id))
    return isMatch || children.length > 0 ? { id, label, children, hidden, isDrawn: Boolean(engine.context.view?.getBounds(id)) } : null
  }

  function buildList(ids: NodeId[]): { children: SceneNode[], hidden: number } {
    const children: SceneNode[] = []
    let index = 0
    for (; index < ids.length && children.length < MAX_CHILDREN; index++) {
      const node = build(ids[index])
      if (node)
        children.push(node)
    }
    return { children, hidden: ids.length - index }
  }

  return buildList(getTopNodes(engine)).children
}

/** Without the nodes that already follow another one, as they are its descendants. */
export function getTopmost(engine: Engine, ids: readonly NodeId[]): NodeId[] {
  const all = new Set(ids)
  return ids.filter((id) => {
    let ancestor = engine.graph.parent[id]
    while (ancestor !== NO_NODE && !all.has(ancestor))
      ancestor = engine.graph.parent[ancestor]
    return ancestor === NO_NODE
  })
}

/** The node drawn under a point given in view coordinates, or `NO_NODE`. */
export function pickNode(engine: Engine, x: number, y: number, tolerance: number): NodeId {
  const view = engine.context.view
  if (!view)
    return NO_NODE

  // A 3D renderer knows what is in front: rectangles cover each other too much there.
  const seen = view.pick?.(x, y) ?? NO_NODE
  if (seen !== NO_NODE)
    return seen

  const nodes = engine.query(Transform)
  const { data } = engine.get(Transform)
  let picked = NO_NODE
  let smallest = Number.POSITIVE_INFINITY

  // The smallest one wins: it would be impossible to reach otherwise.
  for (let i = 0; i < nodes.activeNodeCount; i++) {
    const id = nodes.activeNodes[i]
    const bounds = view.getBounds(id)
    let area: number
    if (bounds) {
      if (x < bounds.x || y < bounds.y || x > bounds.x + bounds.width || y > bounds.y + bounds.height)
        continue
      area = bounds.width * bounds.height
    }
    else {
      const origin = view.worldToView(data.worldX[id], data.worldY[id])
      if (Math.hypot(origin.x - x, origin.y - y) > tolerance)
        continue
      area = tolerance ** 2
    }
    if (area <= smallest) {
      picked = id
      smallest = area
    }
  }
  return picked
}
