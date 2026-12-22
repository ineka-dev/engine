import type { Engine, NodeId, TraitDefinition } from '@ineka/engine'
import type { CollisionWorld } from './CollisionWorld'
import type { Contact, ContactPair } from './ContactPair'
import { EngineError, NO_NODE } from '@ineka/engine'
import { Collider } from './Collider'

/** A node, or all the nodes that have a trait. `Collider` is any node that can touch something. */
export type ContactSide = NodeId | TraitDefinition<any>

/** @internal */
export function getWorld(engine: Engine): CollisionWorld {
  const world = engine.context.collision
  if (!world)
    throw new EngineError(engine, 'ENGINE:FAILURE', 'Collisions need their plugin: call engine.use(collisionPlugin()) first')
  return world
}

/**
 * Calls a function for each pair of nodes that touch, one from each side.
 * Each pair comes once, also when both nodes are on both sides.
 *
 * The callback can create and destroy any node: pairs with a destroyed node are skipped.
 *
 * @example
 * ```ts
 * // Lava hurts for as long as the player stands in it.
 * forEachContact(engine, Player, Lava, (player) => {
 *   health.data.value[player] -= 10 * delta
 * })
 * ```
 */
export function forEachContact(engine: Engine, first: ContactSide, second: ContactSide, callback: (first: NodeId, second: NodeId, contact: Contact) => void): void {
  const world = getWorld(engine)
  const pairs = typeof first === 'number' ? world.getContacts(first) : world.touching
  if (!pairs)
    return
  for (let i = 0; i < pairs.length; i++) {
    if (!pairs[i].isEnded)
      report(engine, pairs[i], first, second, callback)
  }
}

/**
 * Same as {@link forEachContact}, for the pairs that did not touch at the last fixed step.
 * Each `fixed-step` system sees a new contact exactly once.
 *
 * @example
 * ```ts
 * forEachContactStarted(engine, Ball, Brick, (ball, brick) => {
 *   destroyNode(engine, brick)
 * })
 * ```
 */
export function forEachContactStarted(engine: Engine, first: ContactSide, second: ContactSide, callback: (first: NodeId, second: NodeId, contact: Contact) => void): void {
  const pairs = getWorld(engine).started
  for (let i = 0; i < pairs.length; i++) {
    if (!pairs[i].isEnded)
      report(engine, pairs[i], first, second, callback)
  }
}

/**
 * Calls a function for each pair of nodes that touched at the last fixed step, and no longer do.
 *
 * A contact also ends when a node is destroyed or loses its `Collider`. A node that is destroyed is
 * given as `NO_NODE`, and is still found by the traits it had. Nothing is reported when both are.
 *
 * @example
 * ```ts
 * forEachContactEnded(engine, Player, Ladder, (player) => {
 *   climbing.data.isActive[player] = 0
 * })
 * ```
 */
export function forEachContactEnded(engine: Engine, first: ContactSide, second: ContactSide, callback: (first: NodeId, second: NodeId) => void): void {
  const pairs = getWorld(engine).ended
  for (let i = 0; i < pairs.length; i++) {
    if (!pairs[i].isADestroyed || !pairs[i].isBDestroyed)
      report(engine, pairs[i], first, second, callback)
  }
}

/**
 * Whether a node touches another one, or any node with a trait.
 *
 * @example
 * ```ts
 * if (isTouching(engine, player, Ladder)) { ... }
 * ```
 */
export function isTouching(engine: Engine, first: ContactSide, second: ContactSide = Collider): boolean {
  const world = getWorld(engine)
  const pairs = typeof first === 'number' ? world.getContacts(first) : world.touching
  return pairs?.some(pair => !pair.isEnded
    && ((isOnSide(engine, pair, true, first) && isOnSide(engine, pair, false, second))
      || (isOnSide(engine, pair, false, first) && isOnSide(engine, pair, true, second)))) ?? false
}

function report(engine: Engine, pair: ContactPair, first: ContactSide, second: ContactSide, callback: (first: NodeId, second: NodeId, contact: Contact) => void): void {
  const a = pair.isADestroyed ? NO_NODE : pair.a
  const b = pair.isBDestroyed ? NO_NODE : pair.b
  if (isOnSide(engine, pair, true, first) && isOnSide(engine, pair, false, second))
    callback(a, b, pair)
  else if (isOnSide(engine, pair, false, first) && isOnSide(engine, pair, true, second))
    callback(b, a, pair.reversed)
}

function isOnSide(engine: Engine, pair: ContactPair, isA: boolean, side: ContactSide): boolean {
  if (typeof side === 'number')
    return !(isA ? pair.isADestroyed : pair.isBDestroyed) && (isA ? pair.a : pair.b) === side
  return pair.hasTrait(engine, isA, side.id)
}
