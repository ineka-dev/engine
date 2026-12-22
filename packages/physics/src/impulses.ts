import type { Engine, NodeId } from '@ineka/engine'
import { getInverseInertia, getInverseMass } from './mass'
import { Velocity } from './traits'

/**
 * Changes the speed of a dynamic node at once, as a hit does. A heavy node changes less.
 * Does nothing to nodes that cannot be pushed.
 *
 * @example
 * ```ts
 * // A jump.
 * applyImpulse(engine, player, 0, -400)
 *
 * // A hit on one side also makes it turn.
 * applyImpulse(engine, crate, 200, 0, contact.x, contact.y)
 * ```
 *
 * @param engine The engine instance.
 * @param nodeId The node to push.
 * @param x The change of speed, times the mass.
 * @param y The change of speed, times the mass.
 * @param pointX Where the node is hit, in the world. Its center by default.
 * @param pointY Where the node is hit, in the world. Its center by default.
 */
export function applyImpulse(engine: Engine, nodeId: NodeId, x: number, y: number, pointX?: number, pointY?: number): void {
  const inverseMass = getInverseMass(engine, nodeId)
  if (inverseMass === 0)
    return
  const { data } = engine.get(Velocity)
  data.x[nodeId] += x * inverseMass
  data.y[nodeId] += y * inverseMass

  const shapes = engine.context.collision?.shapes
  if (!shapes || (pointX === undefined && pointY === undefined))
    return
  const armX = (pointX ?? shapes.x[nodeId]) - shapes.x[nodeId]
  const armY = (pointY ?? shapes.y[nodeId]) - shapes.y[nodeId]
  data.angular[nodeId] += (armX * y - armY * x) * getInverseInertia(engine, nodeId)
}

/**
 * Pushes a dynamic node during one fixed step: an engine, the wind.
 * Call it from a `fixed-step` system, at each step for as long as the force lasts.
 *
 * @example
 * ```ts
 * if (isKeyDown(engine, 'UP'))
 *   applyForce(engine, ship, 0, -500)
 * ```
 *
 * @param engine The engine instance.
 * @param nodeId The node to push.
 * @param x The acceleration in pixels per second squared, times the mass.
 * @param y The acceleration in pixels per second squared, times the mass.
 * @param pointX Where the node is pushed, in the world. Its center by default.
 * @param pointY Where the node is pushed, in the world. Its center by default.
 */
export function applyForce(engine: Engine, nodeId: NodeId, x: number, y: number, pointX?: number, pointY?: number): void {
  const { timestep } = engine.time
  applyImpulse(engine, nodeId, x * timestep, y * timestep, pointX, pointY)
}
