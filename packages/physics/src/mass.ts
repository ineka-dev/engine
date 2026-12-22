import type { Engine, NodeId } from '@ineka/engine'
import { Collider } from '@ineka/collision'
import { Body } from './traits'

/** 0 for what cannot be pushed. */
export function getInverseMass(engine: Engine, nodeId: NodeId): number {
  if (!engine.has(nodeId, Body))
    return 0
  const { type, mass } = engine.get(Body).data
  return type[nodeId] === 'dynamic' && mass[nodeId] > 0 ? 1 / mass[nodeId] : 0
}

/** 0 for what cannot be turned. */
export function getInverseInertia(engine: Engine, nodeId: NodeId): number {
  const inverseMass = getInverseMass(engine, nodeId)
  const shapes = engine.context.collision?.shapes
  if (inverseMass === 0 || !shapes || !engine.has(nodeId, Collider) || engine.get(Body).data.lockRotation[nodeId])
    return 0
  const width = shapes.halfWidth[nodeId]
  const height = shapes.halfHeight[nodeId]
  const perMass = shapes.radius[nodeId] > 0 ? width * width / 2 : (width * width + height * height) / 3
  return perMass > 0 ? inverseMass / perMass : 0
}
