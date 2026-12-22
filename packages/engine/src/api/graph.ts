import type { Engine } from '../core/Engine'
import type { TraitDefinition, TraitInitializer } from '../core/Trait'
import type { NodeId, NodeRef } from '../types/node'
import { NO_NODE } from '../types/node'

/**
 * Creates a new node in the engine's Data-Oriented Graph.
 * The order of the traits does not matter. If one of them fails, no node is created.
 * @example
 * ```ts
 * const player = createNode(engine, [
 *   Transform({ x: 0, y: 0 }),
 *   Velocity({ x: 5, y: 5 })
 * ])
 * ```
 *
 * @param engine The engine instance.
 * @param traits Optional array of Trait initializers to compose the node.
 * @returns The typed integer ID of the new node.
 */
export function createNode(engine: Engine, traits: TraitInitializer[] = []): NodeId {
  const nodeId = engine.graph.createNode()
  try {
    for (const trait of traits)
      initialize(engine, nodeId, trait, traits)
  }
  catch (error) {
    engine.graph.destroyNode(nodeId)
    throw error
  }
  return nodeId
}

/** Runs an initializer, after the ones that provide the traits it requires or would add with default values. */
function initialize(engine: Engine, nodeId: NodeId, trait: TraitInitializer, siblings: TraitInitializer[], pending: TraitDefinition<any>[] = []): void {
  const def = trait.def
  if (def) {
    for (const required of [...def.requires, ...def.autoAdd]) {
      if (engine.has(nodeId, required) || pending.includes(required))
        continue
      const provider = siblings.find(sibling => sibling.def === required)
      if (provider)
        initialize(engine, nodeId, provider, siblings, [...pending, def])
    }
  }
  trait(engine, nodeId)
}

/**
 * Attaches a child node to a parent node, detaching it from its previous parent.
 * @example
 * ```ts
 * const parent = createNode(engine)
 * const child = createNode(engine)
 * addChild(engine, parent, child)
 * ```
 *
 * @param engine The engine instance.
 * @param parentId The integer ID of the parent node.
 * @param childId The integer ID of the child node.
 */
export function addChild(engine: Engine, parentId: NodeId, childId: NodeId): void {
  engine.graph.addChild(parentId, childId)
}

/**
 * Unlinks a child node from its parent.
 * @example
 * ```ts
 * removeChild(engine, parent, child)
 * ```
 *
 * @param engine The engine instance.
 * @param parentId The integer ID of the parent node.
 * @param childId The integer ID of the child node to remove.
 */
export function removeChild(engine: Engine, parentId: NodeId, childId: NodeId): void {
  engine.graph.removeChild(parentId, childId)
}

/**
 * Destroys a node and its children recursively, freeing their IDs for recycling.
 * Does nothing when the node is already destroyed.
 * @example
 * ```ts
 * destroyNode(engine, enemyId)
 * ```
 *
 * @param engine The engine instance.
 * @param nodeId The integer ID of the node to destroy.
 */
export function destroyNode(engine: Engine, nodeId: NodeId): void {
  engine.graph.destroyNode(nodeId)
}

/**
 * Gets a reference to a node that can be stored: it stops resolving once the node is destroyed,
 * while a plain ID can be reused by another node.
 * @example
 * ```ts
 * missile.target = getNodeRef(engine, enemyId)
 * ```
 */
export function getNodeRef(engine: Engine, nodeId: NodeId): NodeRef {
  return engine.graph.getRef(nodeId)
}

/**
 * Gets the node behind a reference, or `NO_NODE` (-1) once it has been destroyed.
 * @example
 * ```ts
 * const enemyId = resolveNodeRef(engine, missile.target)
 * if (enemyId !== NO_NODE) { ... }
 * ```
 */
export function resolveNodeRef(engine: Engine, ref: NodeRef): NodeId {
  return engine.graph.resolveRef(ref)
}

/**
 * Retrieves all direct children IDs of a given node (Allocates an Array).
 * Consider using `forEachChild` for zero-allocation loops.
 * @example
 * ```ts
 * const children = getChildren(engine, parent)
 * console.log(`Parent has ${children.length} children`)
 * ```
 *
 * @param engine The engine instance.
 * @param nodeId The integer ID of the parent node.
 * @returns An array of child node IDs.
 */
export function getChildren(engine: Engine, nodeId: NodeId): NodeId[] {
  const children: NodeId[] = []
  forEachChild(engine, nodeId, child => children.push(child))
  return children
}

/**
 * Zero-allocation iteration over a node's direct children.
 * The callback can detach or destroy the child it receives, but not the other ones.
 * @example
 * ```ts
 * forEachChild(engine, parentId, (childId) => {
 *   // Fast, zero-allocation loop
 *   console.log(childId)
 * })
 * ```
 *
 * @param engine The engine instance.
 * @param nodeId The parent node ID.
 * @param callback The function to execute for each child.
 */
export function forEachChild(engine: Engine, nodeId: NodeId, callback: (child: NodeId) => void): void {
  let child = engine.graph.firstChild[nodeId]
  while (child !== NO_NODE) {
    const next = engine.graph.nextSibling[child]
    callback(child)
    child = next
  }
}
