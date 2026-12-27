import type { Engine, NodeId } from '@ineka/engine'
import type { CollisionWorld } from './CollisionWorld'
import { EngineError, Transform } from '@ineka/engine'
import { Collider } from './Collider'
import { getWorld } from './contacts'
import { createManifold } from './manifold'
import { collide } from './narrow'

/** How many times a movement can change direction. */
const MAX_SLIDES = 4
/** A surface that leans less than 45 degrees is a floor or a ceiling. */
const FLOOR_LIMIT = Math.SQRT1_2 - 0.001

/** Something that a character ran into. */
export interface CharacterHit {
  node: NodeId
  /** The direction in which the surface faces, with a length of 1. */
  normalX: number
  normalY: number
}

export interface MoveResult {
  /** How far the node has really moved, in the world. */
  x: number
  y: number
  hits: CharacterHit[]
  /** Whether it was stopped by something below it, above it, or on a side. */
  onFloor: boolean
  onCeiling: boolean
  onWall: boolean
}

const manifold = createManifold()

/**
 * Moves a node with a `Collider` by a distance in the world, stops at what blocks it, and slides along it.
 * It does not go through thin walls, whatever the distance. If something has moved into the node,
 * the node is first pushed out.
 *
 * The node is blocked by every `Collider` that its layers let it touch, except sensors.
 * Call it from a `fixed-step` system, for nodes without `Velocity`: physics would move them as well.
 *
 * @example
 * ```ts
 * const move = moveAndSlide(engine, player, speedX * delta, speedY * delta)
 * if (move.onFloor)
 *   speedY = 0
 * ```
 */
export function moveAndSlide(engine: Engine, nodeId: NodeId, dx: number, dy: number): MoveResult {
  const world = getWorld(engine)
  if (!engine.has(nodeId, Collider) || !engine.has(nodeId, Transform))
    throw new EngineError(engine, 'NODE:FAILURE', `Cannot move node ${nodeId}: it needs a Transform and a Collider`)

  world.refresh(nodeId)
  const { shapes } = world
  const { depths } = shapes
  const startX = shapes.x[nodeId]
  const startY = shapes.y[nodeId]
  const result: MoveResult = { x: 0, y: 0, hits: [], onFloor: false, onCeiling: false, onWall: false }

  for (let i = 0; i < MAX_SLIDES && pushOut(world, nodeId, result); i++);

  let lastNormalX = 0
  let lastNormalY = 0
  for (let i = 0; i < MAX_SLIDES && (dx !== 0 || dy !== 0); i++) {
    const node = findFirstHit(world, nodeId, dx, dy)
    if (node === null) {
      shapes.x[nodeId] += dx
      shapes.y[nodeId] += dy
      break
    }
    const { time, normalX, normalY } = world.hit
    // A little back, so that the rest of the movement slides on the surface.
    shapes.x[nodeId] += dx * time + normalX * (depths.hit - depths.rest)
    shapes.y[nodeId] += dy * time + normalY * (depths.hit - depths.rest)
    addHit(result, node, normalX, normalY)

    const against = dx * normalX + dy * normalY
    dx = (dx - against * normalX) * (1 - time)
    dy = (dy - against * normalY) * (1 - time)
    // In a corner, sliding along one side goes into the other one.
    if (dx * lastNormalX + dy * lastNormalY < -1e-9)
      break
    lastNormalX = normalX
    lastNormalY = normalY
  }

  result.x = shapes.x[nodeId] - startX
  result.y = shapes.y[nodeId] - startY
  if (result.x !== 0 || result.y !== 0) {
    world.translate(nodeId, result.x, result.y)
    world.refresh(nodeId)
  }
  return result
}

/** Moves a shape out of the one it is the deepest in. Returns whether there was one. */
function pushOut(world: CollisionWorld, nodeId: NodeId, result: MoveResult): boolean {
  const { depths } = world.shapes
  let deepest: NodeId | null = null
  let depth = depths.hit
  let normalX = 0
  let normalY = 0
  for (const other of world.search(nodeId, 0, 0)) {
    if (!world.canBlock(nodeId, other) || !collide(world.shapes, nodeId, other, manifold) || manifold.depth <= depth)
      continue
    deepest = other
    ;({ depth, normalX, normalY } = manifold)
  }
  if (deepest === null)
    return false
  world.shapes.x[nodeId] += normalX * (depth - depths.rest)
  world.shapes.y[nodeId] += normalY * (depth - depths.rest)
  addHit(result, deepest, normalX, normalY)
  return true
}

/** The details are left in `world.hit`. */
function findFirstHit(world: CollisionWorld, nodeId: NodeId, dx: number, dy: number): NodeId | null {
  let first: NodeId | null = null
  let time = Number.POSITIVE_INFINITY
  let normalX = 0
  let normalY = 0
  for (const other of world.search(nodeId, dx, dy)) {
    if (!world.canBlock(nodeId, other) || !world.sweep(nodeId, dx, dy, other) || world.hit.time >= time)
      continue
    first = other
    ;({ time, normalX, normalY } = world.hit)
  }
  world.hit.time = time
  world.hit.normalX = normalX
  world.hit.normalY = normalY
  return first
}

function addHit(result: MoveResult, node: NodeId, normalX: number, normalY: number): void {
  result.hits.push({ node, normalX, normalY })
  if (normalY < -FLOOR_LIMIT)
    result.onFloor = true
  else if (normalY > FLOOR_LIMIT)
    result.onCeiling = true
  else
    result.onWall = true
}
