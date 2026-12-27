import type { Hit, Manifold, Touched } from './manifold'
import type { Shapes } from './Shapes'
import { collideBoxOutline, collideCircleOutline, sweepBoxOutline, sweepCircleOutline } from './narrow-outline'

/** The small distances that decide what touches, in the unit of the game. */
export interface Depths {
  /**
   * How deep things at rest stay in each other. What is just next to something does not touch it,
   * so this keeps a resting node in contact instead of touching every other step.
   */
  readonly rest: number
  /** Less than this is a rounding error: two tiles side by side do not touch. */
  readonly min: number
  /**
   * Two parallel boxes that only meet by the tip of a corner do not touch. Without this, a box that slides on a row of
   * tiles is stopped by the side of the next tile. It has to be between `rest` and `hit`.
   */
  readonly corner: number
  /** How deep a moving shape goes before it hits something: more than at rest, so that it can slide. */
  readonly hit: number
  /** Points this far from the surface are part of a contact, so that a box at rest keeps both of its corners. */
  readonly margin: number
  /** How much better the side of the first box has to be to replace the one of the second box. */
  readonly side: number
}

/** The depths for a game with this many units in a meter. */
export function createDepths(unitsPerMeter: number): Depths {
  // Chosen for a game in pixels, with 100 of them in a meter.
  const scale = unitsPerMeter / 100
  return { rest: 0.05 * scale, min: 0.001 * scale, corner: 0.08 * scale, hit: 0.1 * scale, margin: 0.1 * scale, side: 0.01 * scale }
}

/** Tells whether two shapes touch, and how in `out`. */
export function collide(shapes: Shapes, a: number, b: number, out: Manifold): boolean {
  const { radius } = shapes
  if (radius[a] < 0 || radius[b] < 0) {
    // Outlines are for what stands still: they do not touch each other.
    if (radius[a] < 0 && radius[b] < 0)
      return false
    const [outline, other, sign] = radius[a] < 0 ? [shapes.outlines[a]!, b, -1] : [shapes.outlines[b]!, a, 1]
    return radius[other] > 0 ? collideCircleOutline(shapes, other, outline, sign, out) : collideBoxOutline(shapes, other, outline, sign, out)
  }
  out.otherCount = 0
  if (shapes.radius[a] > 0)
    return shapes.radius[b] > 0 ? collideCircles(shapes, a, b, out) : collideCircleBox(shapes, a, b, 1, out)
  if (shapes.radius[b] > 0)
    return collideCircleBox(shapes, b, a, -1, out)
  return collideBoxes(shapes, a, b, out)
}

/**
 * Moves a shape in a straight line, and tells whether it hits another one, and how in `out`.
 * A shape that already touches the other one only hits it when it goes deeper.
 * @param shapes Where the shapes are.
 * @param a The shape that moves.
 * @param dx How far it moves.
 * @param dy How far it moves.
 * @param b The shape that does not move.
 * @param depth How deep it goes before that counts as a hit.
 * @param out The result.
 * @param touched For an outline: the sides that are already touched. They only count for a movement that goes
 * against them by more than `least`.
 * @param least See `touched`.
 */
export function sweep(shapes: Shapes, a: number, dx: number, dy: number, b: number, depth: number, out: Hit, touched: Touched | null = null, least: number = 0): boolean {
  const { radius } = shapes
  if (radius[a] < 0 || radius[b] < 0) {
    if (radius[a] < 0 && radius[b] < 0)
      return false
    if (radius[b] < 0)
      return (radius[a] > 0 ? sweepCircleOutline : sweepBoxOutline)(shapes, a, dx, dy, shapes.outlines[b]!, depth, touched, least, out)
    // Seen from the outline, it is the other one that moves.
    if (!(radius[b] > 0 ? sweepCircleOutline : sweepBoxOutline)(shapes, b, -dx, -dy, shapes.outlines[a]!, depth, touched, least, out))
      return false
    out.normalX = -out.normalX
    out.normalY = -out.normalY
    return true
  }
  if (shapes.radius[a] > 0)
    return shapes.radius[b] > 0 ? sweepCircles(shapes, a, dx, dy, b, depth, out) : sweepCircleBox(shapes, a, dx, dy, b, depth, 1, out)
  // Seen from the box, it is the circle that moves the other way.
  if (shapes.radius[b] > 0)
    return sweepCircleBox(shapes, b, -dx, -dy, a, depth, -1, out)
  return sweepBoxes(shapes, a, dx, dy, b, depth, out)
}

function setSinglePoint(out: Manifold, normalX: number, normalY: number, depth: number, x: number, y: number): boolean {
  out.normalX = normalX
  out.normalY = normalY
  out.depth = depth
  out.pointCount = 1
  const point = out.points[0]
  point.x = x
  point.y = y
  point.depth = depth
  point.id = 0
  return true
}

function collideCircles(shapes: Shapes, a: number, b: number, out: Manifold): boolean {
  const dx = shapes.x[a] - shapes.x[b]
  const dy = shapes.y[a] - shapes.y[b]
  const reach = shapes.radius[a] + shapes.radius[b]
  const squared = dx * dx + dy * dy
  if (squared >= reach * reach)
    return false
  const distance = Math.sqrt(squared)
  const depth = reach - distance
  if (depth < shapes.depths.min)
    return false
  const normalX = distance > 0 ? dx / distance : 0
  const normalY = distance > 0 ? dy / distance : -1
  return setSinglePoint(out, normalX, normalY, depth, shapes.x[b] + normalX * (shapes.radius[b] - depth / 2), shapes.y[b] + normalY * (shapes.radius[b] - depth / 2))
}

/** `sign` is -1 when the box is the first of the two shapes. */
function collideCircleBox(shapes: Shapes, circle: number, box: number, sign: number, out: Manifold): boolean {
  const cos = shapes.cos[box]
  const sin = shapes.sin[box]
  const dx = shapes.x[circle] - shapes.x[box]
  const dy = shapes.y[circle] - shapes.y[box]
  // The circle, seen from the box.
  const x = dx * cos + dy * sin
  const y = dy * cos - dx * sin
  const halfWidth = shapes.halfWidth[box]
  const halfHeight = shapes.halfHeight[box]
  const radius = shapes.radius[circle]

  const outX = x - Math.max(-halfWidth, Math.min(halfWidth, x))
  const outY = y - Math.max(-halfHeight, Math.min(halfHeight, y))
  let localX: number
  let localY: number
  let depth: number
  if (outX === 0 && outY === 0) {
    // The center is inside: out by the closest side.
    const depthX = halfWidth - Math.abs(x)
    const depthY = halfHeight - Math.abs(y)
    localX = depthX < depthY ? (x < 0 ? -1 : 1) : 0
    localY = depthX < depthY ? 0 : (y < 0 ? -1 : 1)
    depth = radius + Math.min(depthX, depthY)
  }
  else {
    // A flat side gives an exact normal, so that a ball bounces for a long time without drifting.
    const distance = outX === 0 ? Math.abs(outY) : outY === 0 ? Math.abs(outX) : Math.hypot(outX, outY)
    depth = radius - distance
    if (depth < shapes.depths.min)
      return false
    localX = outX / distance
    localY = outY / distance
  }

  const normalX = localX * cos - localY * sin
  const normalY = localX * sin + localY * cos
  return setSinglePoint(out, normalX * sign, normalY * sign, depth, shapes.x[circle] - normalX * (radius - depth / 2), shapes.y[circle] - normalY * (radius - depth / 2))
}

function collideBoxes(shapes: Shapes, a: number, b: number, out: Manifold): boolean {
  const { cos, sin, halfWidth, halfHeight, depths } = shapes
  const dx = shapes.x[a] - shapes.x[b]
  const dy = shapes.y[a] - shapes.y[b]
  // How much the boxes are turned from each other.
  const turnCos = Math.abs(cos[a] * cos[b] + sin[a] * sin[b])
  const turnSin = Math.abs(sin[a] * cos[b] - cos[a] * sin[b])

  // How deep they are in each other, along the two axes of each box.
  const bx = halfWidth[b] + halfWidth[a] * turnCos + halfHeight[a] * turnSin - Math.abs(dx * cos[b] + dy * sin[b])
  if (bx < depths.min)
    return false
  const by = halfHeight[b] + halfWidth[a] * turnSin + halfHeight[a] * turnCos - Math.abs(dy * cos[b] - dx * sin[b])
  if (by < depths.min)
    return false
  const ax = halfWidth[a] + halfWidth[b] * turnCos + halfHeight[b] * turnSin - Math.abs(dx * cos[a] + dy * sin[a])
  if (ax < depths.min)
    return false
  const ay = halfHeight[a] + halfWidth[b] * turnSin + halfHeight[b] * turnCos - Math.abs(dy * cos[a] - dx * sin[a])
  if (ay < depths.min)
    return false

  // The side of the box that the other one touches. When they are as good, always the same one:
  // changing back and forth would shake a stack.
  const isOnA = Math.min(ax, ay) < Math.min(bx, by) * 0.95 - depths.side
  const depthX = isOnA ? ax : bx
  const depthY = isOnA ? ay : by
  if (depthX < depths.corner && depthY < depths.corner && Math.min(turnCos, turnSin) < 0.1)
    return false

  const face = isOnA ? a : b
  const other = isOnA ? b : a
  const toOtherX = isOnA ? -dx : dx
  const toOtherY = isOnA ? -dy : dy
  const isAlongX = depthX < depthY
  // The normal goes from the box with the side to the other one.
  const axisX = isAlongX ? cos[face] : -sin[face]
  const axisY = isAlongX ? sin[face] : cos[face]
  const direction = toOtherX * axisX + toOtherY * axisY < 0 ? -1 : 1
  const normalX = axisX * direction
  const normalY = axisY * direction
  out.normalX = isOnA ? -normalX : normalX
  out.normalY = isOnA ? -normalY : normalY

  // The side of the other box that faces it.
  const alongX = normalX * cos[other] + normalY * sin[other]
  const alongY = normalY * cos[other] - normalX * sin[other]
  const isOtherX = Math.abs(alongX) > Math.abs(alongY)
  const outX = isOtherX ? -Math.sign(alongX) * halfWidth[other] : 0
  const outY = isOtherX ? 0 : -Math.sign(alongY) * halfHeight[other]
  const sideX = isOtherX ? 0 : halfWidth[other]
  const sideY = isOtherX ? halfHeight[other] : 0
  // Its two corners, seen from the middle of the first box, along the normal and along the side.
  const tangentX = -normalY
  const tangentY = normalX
  const middleX = toOtherX + outX * cos[other] - outY * sin[other]
  const middleY = toOtherY + outX * sin[other] + outY * cos[other]
  const halfX = sideX * cos[other] - sideY * sin[other]
  const halfY = sideX * sin[other] + sideY * cos[other]
  const middleN = middleX * normalX + middleY * normalY
  const middleT = middleX * tangentX + middleY * tangentY
  const halfN = halfX * normalX + halfY * normalY
  const halfT = halfX * tangentX + halfY * tangentY
  const surface = isAlongX ? halfWidth[face] : halfHeight[face]
  const limit = isAlongX ? halfHeight[face] : halfWidth[face]
  const sideId = (isOnA ? 16 : 0) + (isAlongX ? 8 : 0) + (isOtherX ? 4 : 0) + (direction > 0 ? 2 : 0)

  out.pointCount = 0
  out.depth = 0
  for (let end = -1; end <= 1; end += 2) {
    // Cut where the side of the first box ends.
    let position = end
    const t = middleT + halfT * end
    if (Math.abs(t) > limit && Math.abs(halfT) > 1e-9)
      position = Math.max(-1, Math.min(1, ((t > 0 ? limit : -limit) - middleT) / halfT))
    const n = middleN + halfN * position
    const depth = surface - n
    if (depth < -depths.margin)
      continue
    const pointT = middleT + halfT * position
    const point = out.points[out.pointCount++]
    // In the middle of the depth, so that both boxes see it at the same place.
    const middle = n + depth / 2
    point.x = shapes.x[face] + normalX * middle + tangentX * pointT
    point.y = shapes.y[face] + normalY * middle + tangentY * pointT
    point.depth = depth
    point.id = sideId + (end > 0 ? 1 : 0)
    out.depth = Math.max(out.depth, depth)
  }
  return out.pointCount > 0 && out.depth >= depths.min
}

/** A hit at the very start, when the movement goes deeper. */
function hitAtStart(out: Hit, dx: number, dy: number, normalX: number, normalY: number): boolean {
  if (dx * normalX + dy * normalY >= -1e-9)
    return false
  out.time = 0
  out.normalX = normalX
  out.normalY = normalY
  return true
}

/** When a point that moves enters a circle around the origin, or -1. */
function enterCircle(x: number, y: number, dx: number, dy: number, radius: number): number {
  const a = dx * dx + dy * dy
  const b = x * dx + y * dy
  const c = x * x + y * y - radius * radius
  const delta = b * b - a * c
  if (b >= 0 || delta < 0 || a === 0)
    return -1
  const time = (-b - Math.sqrt(delta)) / a
  return time <= 1 ? Math.max(0, time) : -1
}

function sweepCircles(shapes: Shapes, a: number, dx: number, dy: number, b: number, depth: number, out: Hit): boolean {
  const x = shapes.x[a] - shapes.x[b]
  const y = shapes.y[a] - shapes.y[b]
  const reach = shapes.radius[a] + shapes.radius[b]
  const radius = Math.max(reach - depth, reach / 2)
  const distance = Math.hypot(x, y)
  if (distance <= radius)
    return hitAtStart(out, dx, dy, distance > 0 ? x / distance : 0, distance > 0 ? y / distance : -1)

  const time = enterCircle(x, y, dx, dy, radius)
  if (time < 0)
    return false
  out.time = time
  out.normalX = (x + dx * time) / radius
  out.normalY = (y + dy * time) / radius
  return true
}

/** `sign` is -1 when it is the box that moves. */
function sweepCircleBox(shapes: Shapes, circle: number, dx: number, dy: number, box: number, depth: number, sign: number, out: Hit): boolean {
  const cos = shapes.cos[box]
  const sin = shapes.sin[box]
  const fromX = shapes.x[circle] - shapes.x[box]
  const fromY = shapes.y[circle] - shapes.y[box]
  // A point that moves, seen from the box, against the box made bigger by the circle.
  const x = fromX * cos + fromY * sin
  const y = fromY * cos - fromX * sin
  const moveX = dx * cos + dy * sin
  const moveY = dy * cos - dx * sin
  const halfWidth = shapes.halfWidth[box]
  const halfHeight = shapes.halfHeight[box]
  const radius = Math.max(shapes.radius[circle] - depth, shapes.radius[circle] / 2)

  if (!sweepLocal(x, y, moveX, moveY, halfWidth, halfHeight, radius, out))
    return false
  const { normalX, normalY } = out
  out.normalX = (normalX * cos - normalY * sin) * sign
  out.normalY = (normalX * sin + normalY * cos) * sign
  return true
}

/** Moves a point against a box with round corners, centered on the origin. */
function sweepLocal(x: number, y: number, dx: number, dy: number, halfWidth: number, halfHeight: number, radius: number, out: Hit): boolean {
  const outX = Math.max(0, Math.abs(x) - halfWidth)
  const outY = Math.max(0, Math.abs(y) - halfHeight)
  const distance = Math.hypot(outX, outY)
  const signX = x < 0 ? -1 : 1
  const signY = y < 0 ? -1 : 1
  if (distance === 0) {
    const isAlongX = halfWidth - Math.abs(x) < halfHeight - Math.abs(y)
    return hitAtStart(out, dx, dy, isAlongX ? signX : 0, isAlongX ? 0 : signY)
  }
  if (distance <= radius)
    return hitAtStart(out, dx, dy, outX / distance * signX, outY / distance * signY)

  // When it enters the upright box around it.
  let time = 0
  let isAlongX = false
  let end = 1
  for (let axis = 0; axis < 2; axis++) {
    const position = axis === 0 ? x : y
    const move = axis === 0 ? dx : dy
    const reach = (axis === 0 ? halfWidth : halfHeight) + radius
    if (move === 0) {
      if (Math.abs(position) >= reach)
        return false
      continue
    }
    const enter = (-Math.sign(move) * reach - position) / move
    if (enter > time) {
      time = enter
      isAlongX = axis === 0
    }
    end = Math.min(end, (Math.sign(move) * reach - position) / move)
  }
  if (time > end)
    return false

  const hitX = x + dx * time
  const hitY = y + dy * time
  if (Math.abs(hitX) > halfWidth && Math.abs(hitY) > halfHeight) {
    // It enters by a corner, which is round.
    const cornerX = hitX < 0 ? -halfWidth : halfWidth
    const cornerY = hitY < 0 ? -halfHeight : halfHeight
    time = enterCircle(x - cornerX, y - cornerY, dx, dy, radius)
    if (time < 0)
      return false
    out.time = time
    out.normalX = (x + dx * time - cornerX) / radius
    out.normalY = (y + dy * time - cornerY) / radius
    return true
  }
  out.time = time
  out.normalX = isAlongX ? -Math.sign(dx) : 0
  out.normalY = isAlongX ? 0 : -Math.sign(dy)
  return true
}

function sweepBoxes(shapes: Shapes, a: number, dx: number, dy: number, b: number, depth: number, out: Hit): boolean {
  const { cos, sin, halfWidth, halfHeight } = shapes
  const fromX = shapes.x[a] - shapes.x[b]
  const fromY = shapes.y[a] - shapes.y[b]
  const turnCos = Math.abs(cos[a] * cos[b] + sin[a] * sin[b])
  const turnSin = Math.abs(sin[a] * cos[b] - cos[a] * sin[b])

  let start = Number.NEGATIVE_INFINITY
  let end = Number.POSITIVE_INFINITY
  let shallowest = Number.POSITIVE_INFINITY
  let startX = 0
  let startY = 0
  // They touch while they overlap along the two axes of each box.
  for (let i = 0; i < 4; i++) {
    const box = i < 2 ? b : a
    const other = i < 2 ? a : b
    const isX = i % 2 === 0
    const axisX = isX ? cos[box] : -sin[box]
    const axisY = isX ? sin[box] : cos[box]
    const size = isX
      ? halfWidth[box] + halfWidth[other] * turnCos + halfHeight[other] * turnSin
      : halfHeight[box] + halfWidth[other] * turnSin + halfHeight[other] * turnCos
    const reach = Math.max(size - depth, size / 2)
    const position = fromX * axisX + fromY * axisY
    const move = dx * axisX + dy * axisY

    if (Math.abs(move) < 1e-12) {
      if (Math.abs(position) >= reach)
        return false
    }
    else {
      const direction = Math.sign(move)
      const enter = (-direction * reach - position) / move
      if (enter > start) {
        start = enter
        if (enter >= 0) {
          startX = -direction * axisX
          startY = -direction * axisY
        }
      }
      end = Math.min(end, (direction * reach - position) / move)
    }
    if (start < 0 && reach - Math.abs(position) < shallowest) {
      shallowest = reach - Math.abs(position)
      startX = position < 0 ? -axisX : axisX
      startY = position < 0 ? -axisY : axisY
    }
  }
  if (start > end || start > 1 || end <= 0)
    return false
  if (start < 0)
    return hitAtStart(out, dx, dy, startX, startY)
  out.time = start
  out.normalX = startX
  out.normalY = startY
  return true
}
