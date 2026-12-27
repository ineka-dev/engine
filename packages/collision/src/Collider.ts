import type { Outline } from './outline'
import { defineTrait, i32, Transform } from '@ineka/engine'

/**
 * The shape of a node, centered on it: a box (`width` and `height`), a circle (`radius`), or an `outline`.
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
 * Collider({ outline: [{ x: -40, y: 20 }, { x: 0, y: -20 }, { x: 40, y: 20 }] })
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
  /**
   * The corners of a rock, a cave or a wall, from the node. `width`, `height` and `radius` are then ignored.
   * It can bend inwards, and with several loops, one that is inside of another one is a hole, whatever its
   * direction. Solid things that overlap need a node each.
   *
   * It is for what stands still or moves by itself: two outlines do not touch each other. To change it,
   * give a new array.
   */
  outline: null as Outline | null,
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
