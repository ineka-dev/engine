import type { Engine } from '../core/Engine'
import type { NodeId } from '../types/node'
import type { Point } from '../types/view'
import { defineTrait } from '../core/Trait'
import { NO_NODE } from '../types/node'

/**
 * Global Trait Definition for 2D transform data.
 * Contains both Local Space (Source of Truth) and World Space (Computed).
 * Uses `Float32Array` internally for Data-Oriented performance.
 */
export const Transform = defineTrait({
  // Local Coordinates (Source of Truth)
  x: 0,
  y: 0,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,

  // World Coordinates (Read-Only Computed by transformPlugin)
  worldX: 0,
  worldY: 0,
  worldRotation: 0,
  worldScaleX: 1,
  worldScaleY: 1,
}, {
  name: 'Transform',
  transient: ['worldX', 'worldY', 'worldRotation', 'worldScaleX', 'worldScaleY'],
  interpolate: { x: 'number', y: 'number', rotation: 'angle', scaleX: 'number', scaleY: 'number' },
  editor: {
    fields: {
      rotation: { type: 'slider', min: -Math.PI, max: Math.PI, step: 0.01 },
      scaleX: { step: 0.01 },
      scaleY: { step: 0.01 },
      worldX: { readonly: true },
      worldY: { readonly: true },
      worldRotation: { readonly: true },
      worldScaleX: { readonly: true },
      worldScaleY: { readonly: true },
    },
  },
})

/**
 * Gets the node a transform is relative to: the closest ancestor that has a Transform.
 * Ancestors without one, such as the root, do not move their children.
 */
export function getTransformParent(engine: Engine, nodeId: NodeId): NodeId {
  const transform = engine.get(Transform)
  const parent = engine.graph.parent
  let ancestor = parent[nodeId]
  while (ancestor !== NO_NODE && !transform.hasNode(ancestor))
    ancestor = parent[ancestor]
  return ancestor
}

/**
 * Converts a world position to the local space of a node, using its last computed world transform.
 */
export function worldToLocal(engine: Engine, nodeId: NodeId, worldX: number, worldY: number): Point {
  const { data } = engine.get(Transform)

  // 1. Un-translate
  const dx = worldX - data.worldX[nodeId]
  const dy = worldY - data.worldY[nodeId]

  // 2. Un-rotate
  const cos = Math.cos(data.worldRotation[nodeId])
  const sin = Math.sin(data.worldRotation[nodeId])

  // 3. Un-scale
  return {
    x: (dx * cos + dy * sin) / (data.worldScaleX[nodeId] || 1),
    y: (dy * cos - dx * sin) / (data.worldScaleY[nodeId] || 1),
  }
}

/**
 * Sets a node's World Position.
 * Automatically calculates and assigns the exact Local Position required, based on the parent's World Transform.
 */
export function setWorldPosition(engine: Engine, nodeId: NodeId, worldX: number, worldY: number): void {
  const transform = engine.get(Transform)
  if (!transform.hasNode(nodeId))
    return

  const parentId = getTransformParent(engine, nodeId)
  const local = parentId === NO_NODE ? { x: worldX, y: worldY } : worldToLocal(engine, parentId, worldX, worldY)
  transform.data.x[nodeId] = local.x
  transform.data.y[nodeId] = local.y
}

/**
 * Sets a node's World Rotation.
 * Automatically calculates and assigns the exact Local Rotation required, based on the parent's World Transform.
 */
export function setWorldRotation(engine: Engine, nodeId: NodeId, worldRotation: number): void {
  const transform = engine.get(Transform)
  if (!transform.hasNode(nodeId))
    return

  const parentId = getTransformParent(engine, nodeId)
  transform.data.rotation[nodeId] = parentId === NO_NODE
    ? worldRotation
    : worldRotation - transform.data.worldRotation[parentId]
}
