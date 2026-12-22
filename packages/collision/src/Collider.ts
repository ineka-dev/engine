import { defineTrait, i32, Transform } from '@ineka/engine'

/**
 * The shape of a node, centered on it: a box (`width` and `height`), or a circle (`radius`).
 * It follows the world transform of the node: position, rotation and scale, parents included.
 *
 * `layer` says what the node is, and `mask` what it can touch, as bits. Two nodes touch only when
 * each one accepts the other. By default, everything touches everything.
 *
 * A node never touches its own ancestors and descendants.
 *
 * @example
 * ```ts
 * Collider({ width: 60, height: 20 })
 * Collider({ radius: 8 })
 *
 * const PLAYER = 1 << 1
 * const ENEMY = 1 << 2
 * // An enemy that goes through the other enemies.
 * Collider({ radius: 10, layer: ENEMY, mask: ~ENEMY })
 * ```
 */
export const Collider = defineTrait({
  width: 0,
  height: 0,
  /** Makes it a circle when it is more than 0. `width` and `height` are then ignored. */
  radius: 0,
  /** Where the center of the shape is, from the node. */
  offsetX: 0,
  offsetY: 0,
  /** What this node is, as bits. */
  layer: i32(1),
  /** The layers this node can touch, as bits. `-1` is all of them. */
  mask: i32(-1),
  /** Reports contacts, but blocks nothing: a coin, a trigger zone. */
  isSensor: false,
}, {
  name: 'Collider',
  plugin: 'collision',
  requires: [Transform],
  editor: {
    fields: {
      width: { min: 0 },
      height: { min: 0 },
      radius: { min: 0 },
    },
  },
})
