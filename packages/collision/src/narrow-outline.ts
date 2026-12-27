import type { Hit, Manifold, Surface, Touched } from './manifold'
import type { PlacedOutline } from './outline'
import type { Shapes } from './Shapes'
import { createSurface, MAX_SURFACES } from './manifold'
import { CHUNK_SIZE } from './outline'

/** How far a direction can be from what a corner allows: about one degree. */
const CONE_MARGIN = 0.02
/** Two surfaces that face the same way, within one degree, are one. */
const SAME_NORMAL = 0.9998
/** A side is one that is already touched, in a movement, when it faces the same way: within 25 degrees. */
const SAME_SIDE = 0.9
/** Corners of an outline have IDs after those of a box. */
const FIRST_CORNER_ID = 4

/** What was found so far, used again by each search. */
const found: Surface[] = Array.from({ length: MAX_SURFACES }, createSurface)
let foundCount = 0

/** Copies what was found, the deepest first. `sign` is -1 when the outline is the first of the two shapes. */
function report(out: Manifold, sign: number): void {
  let deepest = 0
  for (let i = 1; i < foundCount; i++) {
    if (found[i].depth > found[deepest].depth)
      deepest = i
  }
  copySurface(found[deepest], out, sign)
  out.otherCount = 0
  for (let i = 0; i < foundCount; i++) {
    if (i !== deepest)
      copySurface(found[i], out.others[out.otherCount++], sign)
  }
}

function copySurface(from: Surface, to: Surface, sign: number): void {
  to.normalX = from.normalX * sign
  to.normalY = from.normalY * sign
  to.depth = from.depth
  to.pointCount = from.pointCount
  for (let i = 0; i < from.pointCount; i++)
    Object.assign(to.points[i], from.points[i])
}

/** The surface with this normal, a new one, or null when there are already too many that are deeper. */
function openSurface(normalX: number, normalY: number, depth: number): Surface | null {
  let shallowest = 0
  for (let i = 0; i < foundCount; i++) {
    const surface = found[i]
    if (surface.normalX * normalX + surface.normalY * normalY > SAME_NORMAL) {
      surface.depth = Math.max(surface.depth, depth)
      return surface
    }
    if (surface.depth < found[shallowest].depth)
      shallowest = i
  }
  if (foundCount === MAX_SURFACES && found[shallowest].depth >= depth)
    return null
  const surface = found[foundCount < MAX_SURFACES ? foundCount++ : shallowest]
  surface.normalX = normalX
  surface.normalY = normalY
  surface.depth = depth
  surface.pointCount = 0
  return surface
}

/** Keeps the two points that are the furthest from each other along the surface. */
function addPoint(surface: Surface, x: number, y: number, depth: number, id: number): void {
  const { points, normalX, normalY } = surface
  let index = surface.pointCount
  if (index === 2) {
    const along = (px: number, py: number): number => py * normalX - px * normalY
    const [a, b, c] = [along(points[0].x, points[0].y), along(points[1].x, points[1].y), along(x, y)]
    if (c >= Math.min(a, b) && c <= Math.max(a, b))
      return
    index = Math.abs(a - c) > Math.abs(b - c) ? 1 : 0
  }
  else {
    surface.pointCount++
  }
  const point = points[index]
  point.x = x
  point.y = y
  point.depth = depth
  point.id = id
}

/** Tells whether a circle touches an outline. `sign` is -1 when the outline is the first of the two shapes. */
export function collideCircleOutline(shapes: Shapes, circle: number, outline: PlacedOutline, sign: number, out: Manifold): boolean {
  const { x, y, normalX, normalY, lengths, chunks, cut: { next, previous, isConvex } } = outline
  const radius = shapes.radius[circle]
  const centerX = shapes.x[circle]
  const centerY = shapes.y[circle]
  const { min } = shapes.depths
  if (centerX + radius < outline.left || centerX - radius > outline.right || centerY + radius < outline.top || centerY - radius > outline.bottom)
    return false

  foundCount = 0
  // The closest place of the outline tells on which side of it the center is.
  let nearest = Number.POSITIVE_INFINITY
  let isIn = false
  const { side } = outline
  for (let chunk = 0; chunk < chunks.length; chunk += 4) {
    if (centerX + radius < chunks[chunk] || centerY + radius < chunks[chunk + 1] || centerX - radius > chunks[chunk + 2] || centerY - radius > chunks[chunk + 3])
      continue
    const start = chunk / 4 * CHUNK_SIZE
    const end = Math.min(start + CHUNK_SIZE, x.length)
    for (let i = start; i < end; i++) {
      const fromX = centerX - x[i]
      const fromY = centerY - y[i]
      const along = (fromY * normalX[i] - fromX * normalY[i]) * side
      if (along >= 0 && along <= lengths[i]) {
        const height = fromX * normalX[i] + fromY * normalY[i]
        if (Math.abs(height) < nearest) {
          nearest = Math.abs(height)
          isIn = height < 0
        }
        if (height >= 0 && radius - height >= min)
          touchCircle(centerX, centerY, radius, normalX[i], normalY[i], radius - height)
        continue
      }
      if (along > 0)
        continue
      // Before this edge, and after the previous one: the corner between them is the closest.
      const before = previous[i]
      if ((((centerY - y[before]) * normalX[before] - (centerX - x[before]) * normalY[before]) * side) <= lengths[before])
        continue
      const distance = Math.hypot(fromX, fromY)
      if (distance < nearest) {
        nearest = distance
        isIn = isConvex[i] === 0
      }
      if (isConvex[i] === 1 && radius - distance >= min && distance > 0)
        touchCircle(centerX, centerY, radius, fromX / distance, fromY / distance, radius - distance)
    }
  }

  // Further than that, not every edge was looked at.
  if (nearest > radius)
    isIn = contains(outline, centerX, centerY)
  if (isIn) {
    // Out by the closest side.
    let least = Number.POSITIVE_INFINITY
    let outX = 0
    let outY = 0
    for (let i = 0; i < x.length; i++) {
      const j = next[i]
      const part = clamp(((centerX - x[i]) * (x[j] - x[i]) + (centerY - y[i]) * (y[j] - y[i])) / (lengths[i] * lengths[i] || 1), 0, 1)
      const awayX = x[i] + (x[j] - x[i]) * part - centerX
      const awayY = y[i] + (y[j] - y[i]) * part - centerY
      const distance = Math.hypot(awayX, awayY)
      if (distance >= least)
        continue
      least = distance
      outX = distance > 1e-9 ? awayX / distance : normalX[i]
      outY = distance > 1e-9 ? awayY / distance : normalY[i]
    }
    foundCount = 0
    touchCircle(centerX, centerY, radius, outX, outY, radius + least)
  }
  if (foundCount === 0)
    return false
  report(out, sign)
  return true
}

function touchCircle(x: number, y: number, radius: number, normalX: number, normalY: number, depth: number): void {
  const surface = openSurface(normalX, normalY, depth)
  if (surface && (surface.pointCount === 0 || depth === surface.depth)) {
    surface.pointCount = 0
    addPoint(surface, x - normalX * (radius - depth / 2), y - normalY * (radius - depth / 2), depth, 0)
  }
}

function contains({ x, y, chunks, cut: { next } }: PlacedOutline, pointX: number, pointY: number): boolean {
  let isIn = false
  for (let chunk = 0; chunk < chunks.length; chunk += 4) {
    if (pointY < chunks[chunk + 1] || pointY > chunks[chunk + 3] || pointX > chunks[chunk + 2])
      continue
    const start = chunk / 4 * CHUNK_SIZE
    const end = Math.min(start + CHUNK_SIZE, x.length)
    for (let i = start; i < end; i++) {
      const j = next[i]
      if ((y[i] > pointY) !== (y[j] > pointY) && pointX < x[i] + (pointY - y[i]) / (y[j] - y[i]) * (x[j] - x[i]))
        isIn = !isIn
    }
  }
  return isIn
}

/** Whether something can leave an outline this way, at one of its corners. */
function canLeave({ normalX, normalY, side, cut: { previous, isConvex } }: PlacedOutline, corner: number, x: number, y: number): boolean {
  if (isConvex[corner] === 0)
    return false
  const before = previous[corner]
  return (normalX[before] * y - normalY[before] * x) * side >= -CONE_MARGIN
    && (x * normalY[corner] - y * normalX[corner]) * side >= -CONE_MARGIN
    && x * (normalX[before] + normalX[corner]) + y * (normalY[before] + normalY[corner]) > 0
}

/**
 * Tells whether a box touches an outline. `sign` is -1 when the outline is the first of the two shapes.
 *
 * Each convex piece is compared with the box, like two boxes. The sides between two pieces are no surfaces:
 * what is the closest to such a side belongs to the piece behind it.
 */
export function collideBoxOutline(shapes: Shapes, box: number, outline: PlacedOutline, sign: number, out: Manifold): boolean {
  const { pieces } = outline
  const centerX = shapes.x[box]
  const centerY = shapes.y[box]
  const boundsX = shapes.boundsX[box]
  const boundsY = shapes.boundsY[box]
  if (centerX + boundsX < outline.left || centerX - boundsX > outline.right || centerY + boundsY < outline.top || centerY - boundsY > outline.bottom)
    return false

  foundCount = 0
  let isTouching = false
  for (let i = 0; i < pieces.length; i += 4) {
    if (centerX + boundsX >= pieces[i] && centerY + boundsY >= pieces[i + 1] && centerX - boundsX <= pieces[i + 2] && centerY - boundsY <= pieces[i + 3])
      isTouching = touchPiece(shapes, box, outline, i / 4) || isTouching
  }
  if (!isTouching)
    return false
  if (foundCount === 0)
    pushFromInside(shapes, box, outline)
  report(out, sign)
  return true
}

/** Tells whether a box touches a piece, and adds the surface on which it does, if that is not another piece. */
function touchPiece(shapes: Shapes, box: number, outline: PlacedOutline, piece: number): boolean {
  const { x, y, sideX, sideY, cut: { next, corners, starts } } = outline
  const { min, hit, side: bias } = shapes.depths
  const centerX = shapes.x[box]
  const centerY = shapes.y[box]
  const halfWidth = shapes.halfWidth[box]
  const halfHeight = shapes.halfHeight[box]
  const cos = shapes.cos[box]
  const sin = shapes.sin[box]
  const start = starts[piece]
  const end = starts[piece + 1]
  let least = Number.POSITIVE_INFINITY
  let best = Number.POSITIVE_INFINITY
  let bestEdge = -1
  let bestCorner = -1
  let bestAxis = 0

  for (let k = start; k < end; k++) {
    const i = corners[k]
    const isEdge = next[i] === corners[k + 1 < end ? k + 1 : start]
    const reach = halfWidth * Math.abs(sideX[k] * cos + sideY[k] * sin) + halfHeight * Math.abs(sideY[k] * cos - sideX[k] * sin)
    const depth = reach - (centerX - x[i]) * sideX[k] - (centerY - y[i]) * sideY[k]
    // Between two pieces, both of them have what is right on the line.
    if (depth < (isEdge ? min : -min))
      return false
    least = Math.min(least, depth)
    if (isEdge && depth < best) {
      best = depth
      bestEdge = i
    }
  }
  for (let axis = 0; axis < 4; axis++) {
    // Out by the right, the bottom, the left or the top of the box: the way it would move.
    const outX = axis === 0 ? cos : axis === 1 ? -sin : axis === 2 ? -cos : sin
    const outY = axis === 0 ? sin : axis === 1 ? cos : axis === 2 ? -sin : -cos
    let furthest = Number.NEGATIVE_INFINITY
    for (let k = start; k < end; k++)
      furthest = Math.max(furthest, x[corners[k]] * outX + y[corners[k]] * outY)
    const depth = furthest - centerX * outX - centerY * outY + (axis % 2 === 0 ? halfWidth : halfHeight)
    if (depth < min)
      return false
    least = Math.min(least, depth)
    // A side of the outline is better when it is as good: it does not change while the box slides.
    if (depth >= best * 0.95 - bias)
      continue
    for (let k = start; k < end; k++) {
      if (x[corners[k]] * outX + y[corners[k]] * outY > furthest - min && canLeave(outline, corners[k], outX, outY)) {
        best = depth
        bestEdge = -1
        bestCorner = corners[k]
        bestAxis = axis
        break
      }
    }
  }

  if (best <= least + hit) {
    if (bestEdge !== -1)
      touchEdge(shapes, box, outline, bestEdge)
    else
      touchCorner(shapes, box, outline, bestCorner, bestAxis)
  }
  return true
}

/** The side of a box that lies on an edge of the outline. */
function touchEdge(shapes: Shapes, box: number, { x, y, normalX, normalY, lengths, side }: PlacedOutline, edge: number): void {
  const outX = normalX[edge]
  const outY = normalY[edge]
  const cos = shapes.cos[box]
  const sin = shapes.sin[box]
  const alongX = outX * cos + outY * sin
  const alongY = outY * cos - outX * sin
  const isX = Math.abs(alongX) > Math.abs(alongY)
  const localX = isX ? -Math.sign(alongX) * shapes.halfWidth[box] : 0
  const localY = isX ? 0 : -Math.sign(alongY) * shapes.halfHeight[box]
  const halfX = isX ? 0 : shapes.halfWidth[box]
  const halfY = isX ? shapes.halfHeight[box] : 0
  // The side, seen from the first corner of the edge: up from it, and along it.
  const middleX = shapes.x[box] + localX * cos - localY * sin - x[edge]
  const middleY = shapes.y[box] + localX * sin + localY * cos - y[edge]
  const endX = halfX * cos - halfY * sin
  const endY = halfX * sin + halfY * cos
  const tangentX = -outY * side
  const tangentY = outX * side
  const middleT = middleX * tangentX + middleY * tangentY
  const halfT = endX * tangentX + endY * tangentY
  const middleN = middleX * outX + middleY * outY
  const halfN = endX * outX + endY * outY
  const reach = Math.abs(halfT)
  if (middleT + reach < 0 || middleT - reach > lengths[edge])
    return

  let surface: Surface | null = null
  for (let end = -1; end <= 1; end += 2) {
    let part = end
    const t = middleT + halfT * end
    if ((t < 0 || t > lengths[edge]) && reach > 1e-9)
      part = clamp(((t < 0 ? 0 : lengths[edge]) - middleT) / halfT, -1, 1)
    const height = middleN + halfN * part
    if (-height < -shapes.depths.margin)
      continue
    surface ??= openSurface(outX, outY, -height)
    if (!surface)
      return
    surface.depth = Math.max(surface.depth, -height)
    const along = middleT + halfT * part
    // In the middle of the depth, so that both shapes see it at the same place.
    addPoint(surface, x[edge] + tangentX * along + outX * height / 2, y[edge] + tangentY * along + outY * height / 2, -height, (isX ? 2 : 0) + (end > 0 ? 1 : 0))
  }
}

/** A corner of the outline that sticks in a side of the box. */
function touchCorner(shapes: Shapes, box: number, { x, y, cut: { next, previous } }: PlacedOutline, corner: number, axis: number): void {
  const cos = shapes.cos[box]
  const sin = shapes.sin[box]
  const outX = axis === 0 ? cos : axis === 1 ? -sin : axis === 2 ? -cos : sin
  const outY = axis === 0 ? sin : axis === 1 ? cos : axis === 2 ? -sin : -cos
  const height = axis % 2 === 0 ? shapes.halfWidth[box] : shapes.halfHeight[box]
  const width = axis % 2 === 0 ? shapes.halfHeight[box] : shapes.halfWidth[box]
  const depthOf = (px: number, py: number): number => (px - shapes.x[box]) * outX + (py - shapes.y[box]) * outY + height
  const alongOf = (px: number, py: number): number => (py - shapes.y[box]) * outX - (px - shapes.x[box]) * outY

  const depth = depthOf(x[corner], y[corner])
  const surface = openSurface(outX, outY, depth)
  if (!surface)
    return
  const add = (px: number, py: number, id: number): void => {
    const pointDepth = depthOf(px, py)
    if (pointDepth >= -shapes.depths.margin)
      addPoint(surface, px - outX * pointDepth / 2, py - outY * pointDepth / 2, pointDepth, id)
  }
  const at = alongOf(x[corner], y[corner])
  add(x[corner], y[corner], FIRST_CORNER_ID + corner)
  // The box can also lie on one of the two edges next to it, up to where one of them ends.
  const [before, after] = [previous[corner], next[corner]]
  const other = depthOf(x[before], y[before]) > depthOf(x[after], y[after]) ? before : after
  const end = alongOf(x[other], y[other])
  const part = Math.abs(end) > width ? clamp((Math.sign(end) * width - at) / (end - at), 0, 1) : 1
  add(x[corner] + (x[other] - x[corner]) * part, y[corner] + (y[other] - y[corner]) * part, part < 1 ? (end > 0 ? 1 : 0) : FIRST_CORNER_ID + other)
}

/** The box is so deep that only sides between two pieces are close: out by the closest edge. */
function pushFromInside(shapes: Shapes, box: number, { x, y, normalX, normalY, lengths, cut: { next } }: PlacedOutline): void {
  const centerX = shapes.x[box]
  const centerY = shapes.y[box]
  let least = Number.POSITIVE_INFINITY
  let edge = 0
  let part = 0
  for (let i = 0; i < x.length; i++) {
    const j = next[i]
    const at = clamp(((centerX - x[i]) * (x[j] - x[i]) + (centerY - y[i]) * (y[j] - y[i])) / (lengths[i] * lengths[i] || 1), 0, 1)
    const distance = Math.hypot(x[i] + (x[j] - x[i]) * at - centerX, y[i] + (y[j] - y[i]) * at - centerY)
    if (distance < least) {
      least = distance
      edge = i
      part = at
    }
  }
  const [outX, outY] = [normalX[edge], normalY[edge]]
  const reach = shapes.halfWidth[box] * Math.abs(outX * shapes.cos[box] + outY * shapes.sin[box]) + shapes.halfHeight[box] * Math.abs(outY * shapes.cos[box] - outX * shapes.sin[box])
  const depth = Math.max(shapes.depths.min, reach - (centerX - x[edge]) * outX - (centerY - y[edge]) * outY)
  const surface = openSurface(outX, outY, depth)!
  addPoint(surface, x[edge] + (x[next[edge]] - x[edge]) * part, y[edge] + (y[next[edge]] - y[edge]) * part, depth, FIRST_CORNER_ID + edge)
}

/**
 * Moves a circle against an outline. See `sweep` for the values.
 * An edge only stops what comes from the outside.
 */
export function sweepCircleOutline(shapes: Shapes, circle: number, dx: number, dy: number, outline: PlacedOutline, depth: number, touched: Touched | null, least: number, out: Hit): boolean {
  const { x, y, normalX, normalY, lengths, side, chunks, cut: { previous, isConvex } } = outline
  const centerX = shapes.x[circle]
  const centerY = shapes.y[circle]
  const size = shapes.radius[circle]
  const radius = Math.max(size - depth, size / 2)
  let time = Number.POSITIVE_INFINITY
  let hitX = 0
  let hitY = 0

  for (let chunk = 0; chunk < chunks.length; chunk += 4) {
    if (isAway(chunks, chunk, centerX, centerY, dx, dy, size, size))
      continue
    const start = chunk / 4 * CHUNK_SIZE
    const end = Math.min(start + CHUNK_SIZE, x.length)
    for (let i = start; i < end; i++) {
      const fromX = centerX - x[i]
      const fromY = centerY - y[i]
      const against = -(dx * normalX[i] + dy * normalY[i])
      const height = fromX * normalX[i] + fromY * normalY[i]
      if (against > 1e-9 && height >= 0) {
        const at = Math.max(0, (height - radius) / against)
        const along = ((fromY + dy * at) * normalX[i] - (fromX + dx * at) * normalY[i]) * side
        if (at < time && at <= 1 && along >= 0 && along <= lengths[i] && !isKnown(touched, circle, normalX[i], normalY[i], against, at, least)) {
          time = at
          hitX = normalX[i]
          hitY = normalY[i]
        }
      }
      if (isConvex[i] === 0)
        continue

      const distance = fromX * fromX + fromY * fromY
      if (distance <= radius * radius) {
        const before = previous[i]
        const isAtCorner = (fromY * normalX[i] - fromX * normalY[i]) * side <= 0
          && ((centerY - y[before]) * normalX[before] - (centerX - x[before]) * normalY[before]) * side >= lengths[before]
        const length = Math.sqrt(distance)
        const against = -(dx * fromX + dy * fromY) / length
        if (isAtCorner && time > 0 && against > 1e-9 && !isKnown(touched, circle, fromX / length, fromY / length, against, 0, least)) {
          time = 0
          hitX = fromX / length
          hitY = fromY / length
        }
        continue
      }
      // The corner as a circle that the center runs into.
      const a = dx * dx + dy * dy
      const b = fromX * dx + fromY * dy
      const delta = b * b - a * (distance - radius * radius)
      if (b >= 0 || delta < 0 || radius === 0)
        continue
      const at = (-b - Math.sqrt(delta)) / a
      if (at >= time || at > 1)
        continue
      const cornerX = (fromX + dx * at) / radius
      const cornerY = (fromY + dy * at) / radius
      if (isKnown(touched, circle, cornerX, cornerY, -(dx * cornerX + dy * cornerY), at, least))
        continue
      time = at
      hitX = cornerX
      hitY = cornerY
    }
  }
  if (time > 1)
    return false
  out.time = time
  out.normalX = hitX
  out.normalY = hitY
  return true
}

/** Moves a box against an outline. See `sweep` for the values. */
export function sweepBoxOutline(shapes: Shapes, box: number, dx: number, dy: number, outline: PlacedOutline, depth: number, touched: Touched | null, least: number, out: Hit): boolean {
  const { x, y, normalX, normalY, chunks, cut: { next } } = outline
  const centerX = shapes.x[box]
  const centerY = shapes.y[box]
  const halfWidth = shapes.halfWidth[box]
  const halfHeight = shapes.halfHeight[box]
  const cos = shapes.cos[box]
  const sin = shapes.sin[box]
  // So that a ray does not slip between two edges.
  const seam = shapes.depths.min / 1000
  let time = Number.POSITIVE_INFINITY
  let hitX = 0
  let hitY = 0

  for (let chunk = 0; chunk < chunks.length; chunk += 4) {
    if (isAway(chunks, chunk, centerX, centerY, dx, dy, shapes.boundsX[box], shapes.boundsY[box]))
      continue
    const first = chunk / 4 * CHUNK_SIZE
    const last = Math.min(first + CHUNK_SIZE, x.length)
    for (let i = first; i < last; i++) {
      const outX = normalX[i]
      const outY = normalY[i]
      // It moves along this edge, or out of it.
      if (!(dx * outX + dy * outY < -1e-9))
        continue
      const j = next[i]
      const fromX = centerX - (x[i] + x[j]) / 2
      const fromY = centerY - (y[i] + y[j]) / 2
      const edgeX = (x[j] - x[i]) / 2
      const edgeY = (y[j] - y[i]) / 2

      let start = Number.NEGATIVE_INFINITY
      let end = Number.POSITIVE_INFINITY
      let shallowest = Number.POSITIVE_INFINITY
      let wayX = 0
      let wayY = 0
      // They touch while they overlap along the way out of the edge, and along the two axes of the box.
      for (let axis = 0; axis < 3; axis++) {
        const axisX = axis === 0 ? outX : axis === 1 ? cos : -sin
        const axisY = axis === 0 ? outY : axis === 1 ? sin : cos
        const size = axis === 0
          ? halfWidth * Math.abs(outX * cos + outY * sin) + halfHeight * Math.abs(outY * cos - outX * sin)
          : (axis === 1 ? halfWidth : halfHeight) + Math.abs(edgeX * axisX + edgeY * axisY) + seam
        const reach = Math.max(size - depth, size / 2)
        const position = fromX * axisX + fromY * axisY
        const move = dx * axisX + dy * axisY
        if (Math.abs(move) < 1e-12) {
          if (Math.abs(position) >= reach) {
            end = Number.NEGATIVE_INFINITY
            break
          }
        }
        else {
          const direction = Math.sign(move)
          const enter = (-direction * reach - position) / move
          if (enter > start) {
            start = enter
            if (enter >= 0) {
              wayX = -direction * axisX
              wayY = -direction * axisY
            }
          }
          end = Math.min(end, (direction * reach - position) / move)
        }
        const left = reach - (axis === 0 ? position : Math.abs(position))
        if (start < 0 && left < shallowest) {
          shallowest = left
          wayX = axis > 0 && position < 0 ? -axisX : axisX
          wayY = axis > 0 && position < 0 ? -axisY : axisY
        }
      }
      if (start > end || start > 1 || end <= 0)
        continue
      const at = Math.max(0, start)
      const against = -(dx * wayX + dy * wayY)
      if (at >= time || against <= 1e-9 || isKnown(touched, box, wayX, wayY, against, at, least))
        continue
      time = at
      hitX = wayX
      hitY = wayY
    }
  }
  if (time > 1)
    return false
  out.time = time
  out.normalX = hitX
  out.normalY = hitY
  return true
}

/** Whether a hit is on a side that is already touched, and too weak to count. */
function isKnown(touched: Touched | null, moving: number, normalX: number, normalY: number, against: number, time: number, least: number): boolean {
  if (!touched || (against > least && time > 0))
    return false
  // A contact tells the way out for its first node.
  const limit = touched.a === moving ? SAME_SIDE : -SAME_SIDE
  const isSame = (side: { normalX: number, normalY: number }): boolean => (side.normalX * normalX + side.normalY * normalY) / limit > 1
  return isSame(touched) || touched.others.some(isSame)
}

/** Whether a chunk is out of the way of a shape that moves. */
function isAway(chunks: Float64Array, chunk: number, x: number, y: number, dx: number, dy: number, halfWidth: number, halfHeight: number): boolean {
  return Math.max(x, x + dx) + halfWidth < chunks[chunk] || Math.max(y, y + dy) + halfHeight < chunks[chunk + 1]
    || Math.min(x, x + dx) - halfWidth > chunks[chunk + 2] || Math.min(y, y + dy) - halfHeight > chunks[chunk + 3]
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
