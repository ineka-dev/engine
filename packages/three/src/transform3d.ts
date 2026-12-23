import type { Engine, NodeId, TraitInstance } from '@ineka/engine'
import { defineTrait, getTransformParent, NO_NODE, Transform } from '@ineka/engine'
import * as THREE from 'three'

/**
 * Global Trait Definition for what a `Transform` does not have: how high a node is, and how it leans.
 *
 * The game stays flat, seen from above: `x` of `Transform` is x in three.js, `y` is z, and `rotation`
 * turns around the vertical axis. A rotation of 0 looks towards +x, so that is where a model has to face.
 *
 * It applies to the children too: a turret on a deck that leans, leans with it. Like the fields of
 * `Transform`, these ones are smooth between two fixed steps.
 *
 * @example
 * ```ts
 * createNode(engine, [Transform({ x: 10, y: 5 }), Transform3D({ height: 3 }), Model({ object: drone })])
 * ```
 */
export const Transform3D = defineTrait({
  /** How far above the ground, or above its parent. */
  height: 0,
  /** In radians. A positive one lifts the front. */
  pitch: 0,
  /** In radians. A positive one leans to the right. */
  roll: 0,
  /** The vertical scale. It does not follow the ones of `Transform`: set the three for an even scale. */
  scaleHeight: 1,
}, {
  name: 'Transform3D',
  plugin: 'three',
  requires: [Transform],
  autoAdd: [Transform],
  interpolate: { height: 'number', pitch: 'angle', roll: 'angle', scaleHeight: 'number' },
  editor: {
    fields: {
      height: { step: 0.1 },
      pitch: { type: 'slider', min: -Math.PI, max: Math.PI, step: 0.01 },
      roll: { type: 'slider', min: -Math.PI, max: Math.PI, step: 0.01 },
      scaleHeight: { step: 0.01 },
    },
  },
})

/** The two traits that place a node, to not look for them again for each one. */
export interface Placement {
  readonly flat: TraitInstance<typeof Transform.schema>
  readonly leaning: TraitInstance<typeof Transform3D.schema>
}

export function getPlacement(engine: Engine): Placement {
  return { flat: engine.get(Transform), leaning: engine.get(Transform3D) }
}

/** Writes the matrix of a node relative to its parent, column by column as in three.js. */
export function writeLocalMatrix({ flat, leaning }: Placement, nodeId: NodeId, target: Float32Array | number[], offset: number): void {
  const { data } = flat
  const isUpright = !leaning.hasNode(nodeId)

  const rotation = data.rotation[nodeId]
  const cos = rotation === 0 ? 1 : Math.cos(rotation)
  const sin = rotation === 0 ? 0 : Math.sin(rotation)
  const scaleX = data.scaleX[nodeId]
  const scaleZ = data.scaleY[nodeId]
  const pitch = isUpright ? 0 : leaning.data.pitch[nodeId]
  const roll = isUpright ? 0 : leaning.data.roll[nodeId]
  const scaleHeight = isUpright ? 1 : leaning.data.scaleHeight[nodeId]

  if (pitch === 0 && roll === 0) {
    target[offset] = cos * scaleX
    target[offset + 1] = 0
    target[offset + 2] = sin * scaleX
    target[offset + 4] = 0
    target[offset + 5] = scaleHeight
    target[offset + 6] = 0
    target[offset + 8] = -sin * scaleZ
    target[offset + 9] = 0
    target[offset + 10] = cos * scaleZ
  }
  else {
    const [cosPitch, sinPitch, cosRoll, sinRoll] = [Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)]
    target[offset] = cos * cosPitch * scaleX
    target[offset + 1] = sinPitch * scaleX
    target[offset + 2] = sin * cosPitch * scaleX
    target[offset + 4] = (-cos * sinPitch * cosRoll - sin * sinRoll) * scaleHeight
    target[offset + 5] = cosPitch * cosRoll * scaleHeight
    target[offset + 6] = (-sin * sinPitch * cosRoll + cos * sinRoll) * scaleHeight
    target[offset + 8] = (cos * sinPitch * sinRoll - sin * cosRoll) * scaleZ
    target[offset + 9] = -cosPitch * sinRoll * scaleZ
    target[offset + 10] = (sin * sinPitch * sinRoll + cos * cosRoll) * scaleZ
  }
  target[offset + 3] = 0
  target[offset + 7] = 0
  target[offset + 11] = 0
  target[offset + 12] = data.x[nodeId]
  target[offset + 13] = isUpright ? 0 : leaning.data.height[nodeId]
  target[offset + 14] = data.y[nodeId]
  target[offset + 15] = 1
}

const euler = new THREE.Euler()

/** Places an object like a node that is directly in the one of its parent. */
export function placeLikeNode({ flat, leaning }: Placement, nodeId: NodeId, object: THREE.Object3D): void {
  const { data } = flat
  const isLeaning = leaning.hasNode(nodeId)
  const { height, pitch, roll, scaleHeight } = leaning.data
  object.position.set(data.x[nodeId], isLeaning ? height[nodeId] : 0, data.y[nodeId])
  // The order is the one of the turns: rotation, then pitch, then roll.
  object.quaternion.setFromEuler(euler.set(isLeaning ? roll[nodeId] : 0, -data.rotation[nodeId], isLeaning ? pitch[nodeId] : 0, 'YZX'))
  object.scale.set(data.scaleX[nodeId], isLeaning ? scaleHeight[nodeId] : 1, data.scaleY[nodeId])
}

const local = new THREE.Matrix4()

/** Gets the matrix of a node in the space of one of its ancestors, or in the world for `NO_NODE`. */
export function getMatrixIn(engine: Engine, nodeId: NodeId, ancestor: NodeId, target: THREE.Matrix4): THREE.Matrix4 {
  const placement = getPlacement(engine)
  target.identity()
  if (!engine.has(nodeId, Transform))
    nodeId = getTransformParent(engine, nodeId)
  while (nodeId !== ancestor && nodeId !== NO_NODE) {
    writeLocalMatrix(placement, nodeId, local.elements, 0)
    target.premultiply(local)
    nodeId = getTransformParent(engine, nodeId)
  }
  return target
}

/**
 * Gets where a node is in three.js, with its height and the way it leans, and the ones of its
 * ancestors. It is computed from what the traits hold now: it is right at any time, also without the
 * plugin.
 *
 * @example
 * ```ts
 * const muzzle = new THREE.Vector3(1.2, 0, 0).applyMatrix4(getWorldMatrix(engine, turret))
 * createShot(engine, muzzle.x, muzzle.z, muzzle.y)
 * ```
 *
 * @param engine The engine.
 * @param nodeId The node.
 * @param target The matrix to write in, to not create one each time.
 */
export function getWorldMatrix(engine: Engine, nodeId: NodeId, target: THREE.Matrix4 = new THREE.Matrix4()): THREE.Matrix4 {
  return getMatrixIn(engine, nodeId, NO_NODE, target)
}
