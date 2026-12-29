import type { Engine, NodeId } from '@ineka/engine'
import type { CollisionWorld } from './CollisionWorld'
import { Collider } from './Collider'
import { getWorld } from './contacts'
import { createManifold } from './manifold'
import { collide } from './narrow'

/** What a search can find. */
export interface FindOptions {
  /** The layers to look for, as bits. All of them by default. */
  mask?: number
  /** Finds sensors too. They are left out by default. */
  includeSensors?: boolean
  /**
   * What to leave out: the node that looks, a list of nodes, or a function that returns `true` for them.
   * The function must not search in its turn.
   */
  ignore?: NodeId | readonly NodeId[] | ((nodeId: NodeId) => boolean)
}

/** A box or a circle, by its center. */
export type Area
  = | { x: number, y: number, width: number, height: number, rotation?: number }
    | { x: number, y: number, radius: number }

/** What a ray has hit. */
export interface RaycastHit {
  node: NodeId
  /** Where it was hit. */
  x: number
  y: number
  /** The direction in which the surface faces, with a length of 1. */
  normalX: number
  normalY: number
  /** How far it is from the start of the ray. */
  distance: number
}

const manifold = createManifold()

/** @internal */
export function isFindable(engine: Engine, nodeId: NodeId, options: FindOptions): boolean {
  const { layer, isSensor } = engine.get(Collider).data
  if ((layer[nodeId] & (options.mask ?? -1)) === 0 || (options.includeSensors !== true && isSensor[nodeId] === 1))
    return false
  const { ignore } = options
  if (typeof ignore === 'function')
    return !ignore(nodeId)
  return typeof ignore === 'object' ? !ignore.includes(nodeId) : nodeId !== ignore
}

/**
 * Finds the nodes with a `Collider` at a world position.
 *
 * Like the other searches, it uses the positions of the last fixed step. New nodes are found at once.
 *
 * @example
 * ```ts
 * const [clicked] = queryPoint(engine, pointer.x, pointer.y)
 * ```
 */
export function queryPoint(engine: Engine, x: number, y: number, options: FindOptions = {}): NodeId[] {
  return queryArea(engine, { x, y, width: 0, height: 0 }, options)
}

/**
 * Finds the nodes with a `Collider` that touch a box or a circle, in world coordinates.
 *
 * @example
 * ```ts
 * for (const enemy of queryArea(engine, { x, y, radius: 80 }, { mask: ENEMY }))
 *   hurt(engine, enemy)
 * ```
 */
export function queryArea(engine: Engine, area: Area, options: FindOptions = {}): NodeId[] {
  const world = getWorld(engine)
  const index = setScratch(world, area)
  const nodes: NodeId[] = []
  for (const nodeId of world.search(index, 0, 0)) {
    if (isFindable(engine, nodeId, options) && collide(world.shapes, index, nodeId, manifold))
      nodes.push(nodeId)
  }
  return nodes
}

/**
 * Finds the first node hit by a straight line between two world positions, or null.
 * A shape that contains the start of the line is not hit.
 *
 * @example
 * ```ts
 * const hit = raycast(engine, enemyX, enemyY, playerX, playerY, { ignore: enemy })
 * const canSeePlayer = hit?.node === player
 * ```
 */
export function raycast(engine: Engine, fromX: number, fromY: number, toX: number, toY: number, options: FindOptions = {}): RaycastHit | null {
  const world = getWorld(engine)
  const index = setScratch(world, { x: fromX, y: fromY, width: 0, height: 0 })
  const dx = toX - fromX
  const dy = toY - fromY
  let closest: RaycastHit | null = null
  let closestTime = Number.POSITIVE_INFINITY
  for (const nodeId of world.search(index, dx, dy)) {
    if (!isFindable(engine, nodeId, options) || !world.sweep(index, dx, dy, nodeId, 0))
      continue
    const { time, normalX, normalY } = world.hit
    if (time === 0 || time >= closestTime)
      continue
    closestTime = time
    // Adding 0 turns -0 into 0.
    closest = { node: nodeId, x: fromX + dx * time, y: fromY + dy * time, normalX: normalX + 0, normalY: normalY + 0, distance: Math.hypot(dx, dy) * time }
  }
  return closest
}

function setScratch(world: CollisionWorld, area: Area): number {
  // The nodes created since the last step can have moved it.
  world.readAdded()
  const { shapes } = world
  if ('radius' in area)
    shapes.set(shapes.scratch, area.x, area.y, 0, 0, area.radius, 0)
  else
    shapes.set(shapes.scratch, area.x, area.y, area.width / 2, area.height / 2, 0, area.rotation ?? 0)
  return shapes.scratch
}
