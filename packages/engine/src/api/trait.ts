import type { Engine } from '../core/Engine'
import type { TraitDataSchema, TraitDefinition, TraitValues } from '../core/Trait'
import type { NodeId } from '../types/node'

/**
 * Checks if a Node has a specific Trait.
 *
 * @example
 * ```ts
 * if (hasTrait(engine, nodeId, Render)) { ... }
 * ```
 *
 * @remarks In a hot inner loop, get the instance once with `engine.get(def)` outside of the loop
 * and call its `hasNode(nodeId)`: it saves a Map lookup each time.
 */
export function hasTrait(engine: Engine, nodeId: NodeId, def: TraitDefinition<any>): boolean {
  return engine.has(nodeId, def)
}

/**
 * Adds a Trait to a Node dynamically, with the traits it automatically adds.
 * If the trait has required dependencies, this will throw an error if the node lacks them.
 *
 * @example
 * ```ts
 * addTrait(engine, nodeId, Velocity, { x: 10, y: 0 })
 * ```
 */
export function addTrait<T extends TraitDataSchema>(engine: Engine, nodeId: NodeId, def: TraitDefinition<T>, initial?: Partial<TraitValues<T>>): void {
  engine.get(def).addNode(nodeId, initial)
}

/**
 * Removes a Trait from a Node dynamically.
 *
 * @example
 * ```ts
 * removeTrait(engine, nodeId, Collider)
 * ```
 */
export function removeTrait(engine: Engine, nodeId: NodeId, def: TraitDefinition<any>): void {
  if (engine.has(nodeId, def))
    engine.get(def).removeNode(nodeId)
}
