import { defineTrait, Transform } from '@ineka/engine'

/**
 * How fast a node moves in the world, in pixels per second, and turns, in radians per second.
 * A node with a `Velocity` and no `Body` simply moves, through everything.
 *
 * @example
 * ```ts
 * createNode(engine, [Transform({ x: 100 }), Velocity({ x: 0, y: -300 })])
 * ```
 */
export const Velocity = defineTrait({
  x: 0,
  y: 0,
  /** Clockwise, in radians per second. */
  angular: 0,
}, {
  name: 'Velocity',
  plugin: 'physics',
  requires: [Transform],
  editor: { fields: { angular: { step: 0.1 } } },
})

/**
 * - `dynamic`: falls, is pushed, and bounces.
 * - `kinematic`: follows its `Velocity`, and pushes without being pushed: a lift, a moving wall.
 * - `static`: never moves.
 */
export type BodyType = 'dynamic' | 'kinematic' | 'static'

/**
 * Makes a node a solid object, with the shape of its `Collider`.
 *
 * A node with a `Collider` and no `Body` is already solid for the others, and does not move by itself:
 * walls do not need a `Body`, except to have their own `bounce` and `friction`.
 *
 * @example
 * ```ts
 * createNode(engine, [
 *   Transform({ x: 100, y: 100 }),
 *   Collider({ radius: 8 }),
 *   Velocity({ x: 300, y: -300 }),
 *   Body({ bounce: 1, friction: 0, gravityScale: 0 }),
 * ])
 * ```
 */
export const Body = defineTrait({
  type: 'dynamic' as BodyType,
  /** More than 0. Only the differences between nodes matter. */
  mass: 1,
  /** How much speed it keeps when it hits something: 0 for none, 1 for all of it. The highest of the two nodes counts. */
  bounce: 0,
  /** How hard it is to slide on, from 0 (ice) to 1 and more. Both nodes count. */
  friction: 0.4,
  /** How much gravity it feels: 0 floats, and -1 falls up. */
  gravityScale: 1,
  /** How fast it slows down by itself, moving and turning, like in water. */
  damping: 0,
  /** Never turns. */
  lockRotation: false,
}, {
  name: 'Body',
  plugin: 'physics',
  requires: [Transform],
  autoAdd: [Velocity],
  editor: {
    fields: {
      mass: { min: 0.001, step: 0.1 },
      bounce: { type: 'slider', min: 0, max: 1, step: 0.01 },
      friction: { type: 'slider', min: 0, max: 1, step: 0.01 },
      gravityScale: { step: 0.1 },
      damping: { min: 0, step: 0.1 },
    },
  },
})
