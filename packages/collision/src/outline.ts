import type { Point } from '@ineka/engine'

/**
 * The corners of a shape, in order and in any direction. It closes by itself, and its inside is solid.
 * With several loops, one that is inside of another one is a hole.
 */
export type Outline = readonly Point[] | readonly (readonly Point[])[]

/** How many edges share a box, to skip the ones that are far away. */
export const CHUNK_SIZE = 8
/** How far from a side a point is still on it, for each unit of its length. */
const ON_LINE = 1e-6

/** An outline cut in convex pieces, in the space of its node. */
export interface CutOutline {
  readonly x: Float64Array
  readonly y: Float64Array
  /** The next and the previous corner. An edge has the index of its first corner. */
  readonly next: Int32Array
  readonly previous: Int32Array
  /** Whether a corner sticks out. The other ones are dents, that nothing can touch. */
  readonly isConvex: Uint8Array
  /** The corners of all pieces, one piece after the other. */
  readonly corners: Int32Array
  /** Where each piece starts in `corners`, and one more for the end. */
  readonly starts: Int32Array
  /** A place where the lines cross, which they should not: what is solid around it can be wrong. */
  readonly crossing: Point | null
}

type Loop = Point[]

/** The result for each outline: many nodes can have the same one. */
const cuts = new WeakMap<Outline, CutOutline | null>()

/** Cuts an outline in convex pieces, or gives null when it has no area. */
export function cutOutline(outline: Outline): CutOutline | null {
  let cut = cuts.get(outline)
  if (cut === undefined) {
    cut = cutLoops(getLoops(outline))
    cuts.set(outline, cut)
  }
  return cut
}

/** The loops of an outline, also when it is a single one. */
export function getLoops(outline: Outline): readonly (readonly Point[])[] {
  return Array.isArray(outline[0]) ? outline as readonly (readonly Point[])[] : [outline as readonly Point[]]
}

function cutLoops(source: readonly (readonly Point[])[]): CutOutline | null {
  const loops = source.map(clean).filter(loop => loop.length > 2)
  if (loops.length === 0)
    return null
  // In a loop in an even number of other ones, the inside is solid. In a hole, it is the outside.
  const boxes = loops.map(getBox)
  const places = loops.map((loop, i) => loops.map((other, j) => i !== j && isOverlapping(boxes[i], boxes[j]) ? comparePlaces(loop, other, boxes[j]) : null))
  const levels = places.map(others => others.filter(place => place?.isIn).length)
  loops.forEach((loop, i) => {
    if ((getArea(loop) > 0) !== (levels[i] % 2 === 0))
      loop.reverse()
  })

  const points = loops.flat()
  const count = points.length
  const cut = {
    x: Float64Array.from(points, point => point.x),
    y: Float64Array.from(points, point => point.y),
    next: new Int32Array(count),
    previous: new Int32Array(count),
    isConvex: new Uint8Array(count),
  }
  const firsts: number[] = []
  let first = 0
  for (const { length } of loops) {
    firsts.push(first)
    for (let i = 0; i < length; i++) {
      cut.next[first + i] = first + (i + 1) % length
      cut.previous[first + i] = first + (i + length - 1) % length
    }
    first += length
  }
  for (let i = 0; i < count; i++)
    cut.isConvex[i] = turn(points[cut.previous[i]], points[i], points[cut.next[i]]) > 0 ? 1 : 0

  const pieces: number[][] = []
  const indexesOf = (loop: number): number[] => loops[loop].map((_, i) => firsts[loop] + i)
  for (let i = 0; i < loops.length; i++) {
    if (levels[i] % 2 !== 0)
      continue
    const holes = loops.map((_, j) => j).filter(j => levels[j] === levels[i] + 1 && places[j][i]?.isIn)
    const ring = openHoles(points, indexesOf(i), holes.map(indexesOf))
    pieces.push(...mergePieces(points, cut.next, clipEars(points, ring)))
  }

  const starts = new Int32Array(pieces.length + 1)
  pieces.forEach((piece, i) => starts[i + 1] = starts[i] + piece.length)
  const crossing = findCrossing(loops) ?? places.flat().find(place => place?.crossing)?.crossing ?? null
  return { ...cut, corners: Int32Array.from(pieces.flat()), starts, crossing }
}

/** Twice the area of a triangle: more than 0 when it turns the way of a solid loop. */
function turn(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
}

function getArea(loop: Loop): number {
  let area = 0
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++)
    area += loop[j].x * loop[i].y - loop[i].x * loop[j].y
  return area
}

interface Box {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

function getBox(points: readonly Point[]): Box {
  const box = { left: Number.POSITIVE_INFINITY, right: Number.NEGATIVE_INFINITY, top: Number.POSITIVE_INFINITY, bottom: Number.NEGATIVE_INFINITY }
  for (const { x, y } of points) {
    box.left = Math.min(box.left, x)
    box.right = Math.max(box.right, x)
    box.top = Math.min(box.top, y)
    box.bottom = Math.max(box.bottom, y)
  }
  return box
}

function isOverlapping(one: Box, two: Box): boolean {
  return one.left <= two.right && one.right >= two.left && one.top <= two.bottom && one.bottom >= two.top
}

/** Whether a point is inside of a loop, or null when it is on its line. */
function isInside(loop: Loop, x: number, y: number): boolean | null {
  let isIn = false
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[j]
    const b = loop[i]
    const sideX = b.x - a.x
    const sideY = b.y - a.y
    const size = sideX * sideX + sideY * sideY
    const along = (x - a.x) * sideX + (y - a.y) * sideY
    const away = (x - a.x) * sideY - (y - a.y) * sideX
    if (away * away <= size * size * ON_LINE ** 2 && along >= 0 && along <= size)
      return null
    if ((a.y > y) !== (b.y > y) && x < a.x + (y - a.y) / sideY * sideX)
      isIn = !isIn
  }
  return isIn
}

/**
 * Whether a loop is inside of another one. Loops can share a corner or a side, so this looks at each corner and
 * the middle of each side: the ones on the line of the other loop tell nothing, and the rest has to agree.
 */
function comparePlaces(loop: Loop, other: Loop, box: Box): { isIn: boolean, crossing: Point | null } {
  let isIn: boolean | null = null
  for (let i = 0; i < loop.length; i++) {
    const next = loop[(i + 1) % loop.length]
    for (const part of [0, 0.5]) {
      const x = loop[i].x + (next.x - loop[i].x) * part
      const y = loop[i].y + (next.y - loop[i].y) * part
      const isAway = x < box.left || x > box.right || y < box.top || y > box.bottom
      const isPointIn = isAway ? false : isInside(other, x, y)
      if (isIn !== null && isPointIn !== null && isPointIn !== isIn)
        return { isIn, crossing: { x, y } }
      isIn ??= isPointIn
    }
  }
  return { isIn: isIn ?? false, crossing: null }
}

/** Finds two sides that cross, of one loop or of two. Sides that only touch are fine. */
function findCrossing(loops: Loop[]): Point | null {
  const sides = loops.flatMap(loop => loop.map((a, i) => {
    const b = loop[(i + 1) % loop.length]
    return { a, b, box: getBox([a, b]) }
  })).sort((one, two) => one.box.left - two.box.left)
  for (let i = 0; i < sides.length; i++) {
    const { a, b, box } = sides[i]
    for (let j = i + 1; j < sides.length && sides[j].box.left <= box.right; j++) {
      const { a: c, b: d, box: otherBox } = sides[j]
      if (!isOverlapping(box, otherBox))
        continue
      const limit = Math.max((b.x - a.x) ** 2 + (b.y - a.y) ** 2, (d.x - c.x) ** 2 + (d.y - c.y) ** 2) * ON_LINE
      const [fromC, fromD, fromA, fromB] = [turn(a, b, c), turn(a, b, d), turn(c, d, a), turn(c, d, b)]
      if (Math.min(Math.abs(fromC), Math.abs(fromD), Math.abs(fromA), Math.abs(fromB)) > limit && (fromC > 0) !== (fromD > 0) && (fromA > 0) !== (fromB > 0)) {
        const part = fromA / (fromA - fromB)
        return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }
      }
    }
  }
  return null
}

/** Leaves out the points that change nothing: twice the same, in the middle of a straight line, or a spike without a width. */
function clean(source: readonly Point[]): Loop {
  const loop = source.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y))
  for (let i = 0, left = loop.length; loop.length > 2 && left > 0; left--) {
    const { length } = loop
    const [a, b, c] = [loop[(i + length - 1) % length], loop[i % length], loop[(i + 1) % length]]
    const size = Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y)
    if (Math.abs(turn(a, b, c)) > size * 1e-6) {
      i++
      continue
    }
    loop.splice(i % length, 1)
    // The two points around it have new neighbors.
    i = Math.max(0, i % length - 1)
    left = loop.length + 1
  }
  return loop
}

/** Joins each hole to the loop around it with a cut, so that a single loop is left. */
function openHoles(points: readonly Point[], outer: number[], holes: number[][]): number[] {
  const rightmost = (hole: number[]): number => hole.reduce((best, id) => points[id].x > points[best].x ? id : best)
  let ring = outer
  // From the right, so that no other hole is in the way.
  const rest = holes.map(hole => ({ hole, from: rightmost(hole) })).sort((a, b) => points[b.from].x - points[a.from].x)
  for (let i = 0; i < rest.length; i++) {
    const { hole, from } = rest[i]
    const lines = [ring, ...rest.slice(i).map(other => other.hole)]
    const at = findBridge(points, ring, lines, from)
    const start = hole.indexOf(from)
    ring = [...ring.slice(0, at + 1), ...hole.slice(start), ...hole.slice(0, start + 1), ...ring.slice(at)]
  }
  return ring
}

/** The closest place of a ring that a point sees, with nothing in between. */
function findBridge(points: readonly Point[], ring: number[], lines: number[][], from: number): number {
  const start = points[from]
  const distance = (id: number): number => (points[id].x - start.x) ** 2 + (points[id].y - start.y) ** 2
  const closest = ring.map((id, at) => ({ at, far: distance(id) })).sort((a, b) => a.far - b.far)
  for (const { at } of closest) {
    const end = points[ring[at]]
    // A corner can be there twice, after the cut of another hole: the right one is open towards the point.
    const [before, after] = [points[ring[(at + ring.length - 1) % ring.length]], points[ring[(at + 1) % ring.length]]]
    const isOpen = turn(before, end, after) > 0
      ? turn(before, end, start) > 0 && turn(end, after, start) > 0
      : turn(before, end, start) > 0 || turn(end, after, start) > 0
    if (isOpen && !lines.some(line => line.some((id, i) => isCrossing(start, end, points[id], points[line[(i + 1) % line.length]]))))
      return at
  }
  return closest[0].at
}

function isCrossing(a: Point, b: Point, c: Point, d: Point): boolean {
  return (turn(a, b, c) > 0) !== (turn(a, b, d) > 0) && (turn(c, d, a) > 0) !== (turn(c, d, b) > 0)
    && c !== a && c !== b && d !== a && d !== b
}

/** Cuts a loop in triangles, one corner after the other. */
function clipEars(points: readonly Point[], ring: number[]): number[][] {
  const triangles: number[][] = []
  const left = [...ring]
  let at = 0
  let tries = 0
  while (left.length > 3) {
    const { length } = left
    at %= length
    const corner = [left[(at + length - 1) % length], left[at], left[(at + 1) % length]]
    // A loop that crosses itself can have no good corner left: any of them ends it.
    if (tries <= length && !isEar(points, left, corner, tries > length / 2 && length < 5)) {
      at++
      tries++
      continue
    }
    triangles.push(corner)
    left.splice(at, 1)
    // Not the next one: it would make a fan of thin triangles.
    at++
    tries = 0
  }
  triangles.push(left)
  return triangles.filter(([a, b, c]) => turn(points[a], points[b], points[c]) > 0)
}

function isEar(points: readonly Point[], ring: number[], [i, j, k]: number[], isLast: boolean): boolean {
  const [a, b, c] = [points[i], points[j], points[k]]
  const area = turn(a, b, c)
  if (!(area > 0))
    return isLast && area === 0
  return !ring.some((id) => {
    const point = points[id]
    return id !== i && id !== j && id !== k
      && turn(a, b, point) >= 0 && turn(b, c, point) >= 0 && turn(c, a, point) >= 0
  })
}

/** Puts pieces together as long as they stay convex: fewer of them to look at. */
function mergePieces(points: readonly Point[], next: Int32Array, triangles: number[][]): number[][] {
  const count = points.length
  const pieces: (number[] | null)[] = [...triangles]
  const owners = new Map<number, number>()
  triangles.forEach((piece, i) => piece.forEach((id, k) => owners.set(id * count + piece[(k + 1) % 3], i)))

  for (const piece of triangles) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [piece[k], piece[(k + 1) % 3]]
      const [one, two] = [owners.get(a * count + b), owners.get(b * count + a)]
      if (next[a] === b || one === undefined || two === undefined || one === two)
        continue
      // The first one from `b` to `a`, then the second one from `a` to `b`.
      const start = startAt(pieces[one]!, b)
      const end = startAt(pieces[two]!, a)
      const isRound = turn(points[start.at(-2)!], points[a], points[end[1]]) >= 0 && turn(points[end.at(-2)!], points[b], points[start[1]]) >= 0
      if (!isRound)
        continue
      const merged = [...start, ...end.slice(1, -1)]
      pieces[one] = merged
      pieces[two] = null
      owners.delete(a * count + b)
      owners.delete(b * count + a)
      merged.forEach((id, i) => owners.set(id * count + merged[(i + 1) % merged.length], one))
    }
  }
  return pieces.filter(piece => piece !== null)
}

function startAt(piece: number[], id: number): number[] {
  const at = piece.indexOf(id)
  return [...piece.slice(at), ...piece.slice(0, at)]
}

/** The scale, the rotation and the place of a node. */
export interface Placement {
  readonly x: number
  readonly y: number
  readonly cos: number
  readonly sin: number
  readonly scaleX: number
  readonly scaleY: number
  readonly offsetX: number
  readonly offsetY: number
}

/** An outline where its node is. */
export class PlacedOutline {
  public readonly x!: Float64Array
  public readonly y!: Float64Array
  /** The way out of each edge. */
  public readonly normalX!: Float64Array
  public readonly normalY!: Float64Array
  public readonly lengths!: Float64Array
  /** The way out of each side of the pieces, in the order of `corners`. */
  public readonly sideX: Float64Array
  public readonly sideY: Float64Array
  /** The boxes around each chunk of edges, then around each piece: left, top, right, bottom. */
  public readonly chunks: Float64Array
  public readonly pieces: Float64Array
  /** -1 in a mirror, where the corners go the other way round. */
  public side: number = 1

  public left: number = 0
  public top: number = 0
  public right: number = 0
  public bottom: number = 0

  constructor(public readonly cut: CutOutline) {
    const count = cut.x.length
    for (const key of ['x', 'y', 'normalX', 'normalY', 'lengths'] as const)
      this[key] = new Float64Array(count)
    this.sideX = new Float64Array(cut.corners.length)
    this.sideY = new Float64Array(cut.corners.length)
    this.chunks = new Float64Array(Math.ceil(count / CHUNK_SIZE) * 4)
    this.pieces = new Float64Array((cut.starts.length - 1) * 4)
  }

  public place({ x, y, cos, sin, scaleX, scaleY, offsetX, offsetY }: Placement): void {
    const { cut, chunks, pieces } = this
    const count = cut.x.length
    this.side = scaleX * scaleY < 0 ? -1 : 1
    for (let i = 0; i < count; i++) {
      const localX = (cut.x[i] + offsetX) * scaleX
      const localY = (cut.y[i] + offsetY) * scaleY
      this.x[i] = x + localX * cos - localY * sin
      this.y[i] = y + localX * sin + localY * cos
    }
    for (let i = 0; i < count; i++)
      this.lengths[i] = this._setNormal(this.normalX, this.normalY, i, i, cut.next[i])

    chunks.fill(Number.POSITIVE_INFINITY)
    for (let i = 0; i < count; i++) {
      const chunk = (i / CHUNK_SIZE | 0) * 4
      this._extend(chunks, chunk, i)
      this._extend(chunks, chunk, cut.next[i])
    }
    pieces.fill(Number.POSITIVE_INFINITY)
    for (let piece = 0; piece < cut.starts.length - 1; piece++) {
      const [start, end] = [cut.starts[piece], cut.starts[piece + 1]]
      for (let k = start; k < end; k++) {
        this._extend(pieces, piece * 4, cut.corners[k])
        this._setNormal(this.sideX, this.sideY, k, cut.corners[k], cut.corners[k + 1 < end ? k + 1 : start])
      }
    }
    // Right and bottom are kept with the other sign, so that everything starts at infinity.
    for (const boxes of [chunks, pieces]) {
      for (let i = 0; i < boxes.length; i += 4) {
        boxes[i + 2] = -boxes[i + 2]
        boxes[i + 3] = -boxes[i + 3]
      }
    }

    this.left = this.top = Number.POSITIVE_INFINITY
    this.right = this.bottom = Number.NEGATIVE_INFINITY
    for (let i = 0; i < chunks.length; i += 4) {
      this.left = Math.min(this.left, chunks[i])
      this.top = Math.min(this.top, chunks[i + 1])
      this.right = Math.max(this.right, chunks[i + 2])
      this.bottom = Math.max(this.bottom, chunks[i + 3])
    }
  }

  private _setNormal(targetX: Float64Array, targetY: Float64Array, index: number, from: number, to: number): number {
    const dx = this.x[to] - this.x[from]
    const dy = this.y[to] - this.y[from]
    const length = Math.hypot(dx, dy)
    const scale = length > 0 ? this.side / length : 0
    targetX[index] = dy * scale
    targetY[index] = -dx * scale
    return length
  }

  private _extend(boxes: Float64Array, start: number, corner: number): void {
    boxes[start] = Math.min(boxes[start], this.x[corner])
    boxes[start + 1] = Math.min(boxes[start + 1], this.y[corner])
    boxes[start + 2] = Math.min(boxes[start + 2], -this.x[corner])
    boxes[start + 3] = Math.min(boxes[start + 3], -this.y[corner])
  }
}
