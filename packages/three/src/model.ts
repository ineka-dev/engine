import type * as THREE from 'three'
import { defineTrait, Transform } from '@ineka/engine'

/**
 * Global Trait Definition for a node drawn with a three.js object of your own.
 *
 * Objects are nested like their nodes: it goes in the one of the closest ancestor that has a `Model`,
 * or in the scene. The plugin sets its position, its quaternion and its scale. For a model that does
 * not face +x, or that is not centered, put it in a `THREE.Group` and move it there.
 *
 * It holds a live object, so it is not saved in scene files.
 *
 * @example
 * ```ts
 * const mech = createNode(engine, [Transform({ x: 4 }), Model({ object: new THREE.Mesh(geometry, material) })])
 * ```
 */
export const Model = defineTrait({
  object: null as THREE.Object3D | null,
  /**
   * Whether its geometries and its materials are freed with the node. Leave it off when something
   * else uses them. Textures are never freed.
   */
  dispose: false,
}, {
  name: 'Model',
  plugin: 'three',
  requires: [Transform],
  autoAdd: [Transform],
  transient: true,
})
