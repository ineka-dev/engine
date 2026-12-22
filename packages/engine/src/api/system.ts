import type { Engine } from '../core/Engine'
import type { Query, TraitInstances } from '../core/Query'
import type { SystemFunction } from '../core/System'
import type { TraitDefinition } from '../core/Trait'
import type { NodeId } from '../types/node'

type NodeCallback = (engine: Engine, delta: number, nodeId: NodeId, ...traits: any[]) => void

/**
 * Creates a system that calls a function for each node that has the given traits,
 * with the trait instances ready to use (`transform.data.x[nodeId]`).
 *
 * The callback can create and destroy any node: destroyed nodes are skipped,
 * and new ones are visited from the next run.
 *
 * @example
 * ```ts
 * export const movementSystem = defineSystem(
 *   [Transform, Velocity],
 *   (engine, delta, nodeId, transform, velocity) => {
 *     transform.data.x[nodeId] += velocity.data.x[nodeId] * delta
 *     transform.data.y[nodeId] += velocity.data.y[nodeId] * delta
 *   }
 * )
 * ```
 *
 * @remarks For tens of thousands of nodes, a system with its own loop over `engine.query(...)`
 * avoids one function call per node.
 */
export function defineSystem<T extends TraitDefinition<any>[]>(
  defs: [...T],
  callback: (engine: Engine, delta: number, nodeId: NodeId, ...traits: TraitInstances<T>) => void,
): SystemFunction {
  let lastEngine: Engine | null = null
  let query: Query<T>

  const system: SystemFunction = (engine, delta) => {
    if (engine !== lastEngine) {
      query = engine.query(...defs) as Query<T>
      lastEngine = engine
    }
    if (query.activeNodeCount > 0)
      engine.batch(() => runForEach(engine, delta, query, callback as NodeCallback))
  }

  return Object.defineProperty(system, 'name', { value: defs.map(def => def.name).join(', ') })
}

function runForEach(engine: Engine, delta: number, query: Query, callback: NodeCallback): void {
  const nodes = query.activeNodes
  const count = query.activeNodeCount
  const traits = query.traits as any[]
  const [a, b, c] = traits

  for (let i = 0; i < count; i++) {
    const nodeId = nodes[i]
    if (engine.hasPendingChanges && !query.matches(nodeId))
      continue

    // Spreading is several times slower than plain arguments.
    switch (traits.length) {
      case 1:
        callback(engine, delta, nodeId, a)
        break
      case 2:
        callback(engine, delta, nodeId, a, b)
        break
      case 3:
        callback(engine, delta, nodeId, a, b, c)
        break
      default:
        callback(engine, delta, nodeId, ...traits)
    }
  }
}
