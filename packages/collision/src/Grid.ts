import type { NodeId } from '@ineka/engine'
import type { Shapes } from './Shapes'
import { NO_NODE } from '@ineka/engine'

/** The smallest cells, in meters: 16 pixels by default. Smaller shapes share them. */
const CELL_SIZE = 0.16
const MAX_LEVEL = 26
const OUTSIDE = -1

/**
 * Finds the shapes near a place.
 *
 * There is one grid per size of shape, with cells twice as big each time. A shape is in the cell of
 * its center, in the first grid whose cells are bigger than it. So it is in one cell only, whatever its
 * size, and it cannot stick out by more than half a cell: a search knows how far to look.
 * Only shapes that change cell cost something, and there is no cell size to choose.
 */
export class Grid {
  /** The result of the last `search`. */
  public readonly found: NodeId[] = []

  /** The first shape of each bucket. Cells are spread over the buckets by a hash. */
  private _heads!: Int32Array
  private _next!: Int32Array
  private _previous!: Int32Array
  private _level!: Int8Array
  private _cellX!: Int32Array
  private _cellY!: Int32Array
  /** The size of the cells of the first grid. */
  private readonly _cellSize: number
  /** The shapes of each grid, and where each shape is in that list. */
  private readonly _members: NodeId[][] = Array.from({ length: MAX_LEVEL + 1 }, () => [])
  private _member!: Int32Array

  /** The line of the current search, and how far a box around it reaches to its sides, times its length. */
  private _fromX: number = 0
  private _fromY: number = 0
  private _lineX: number = 0
  private _lineY: number = 0
  private _lineReach: number = 0

  constructor(private readonly _shapes: Shapes) {
    this._cellSize = CELL_SIZE * _shapes.unitsPerMeter
    this.resize()
  }

  /** Follows the size of the graph. */
  public resize(): void {
    const capacity = this._shapes.scratch
    if (this._next?.length === capacity)
      return
    const levels = this._level
    this._level = new Int8Array(capacity).fill(OUTSIDE)
    this._next = new Int32Array(capacity)
    this._previous = new Int32Array(capacity)
    this._cellX = new Int32Array(capacity)
    this._cellY = new Int32Array(capacity)
    this._member = new Int32Array(capacity)
    this._heads = new Int32Array(2 ** Math.ceil(Math.log2(capacity * 2))).fill(NO_NODE)
    for (const members of this._members)
      members.length = 0
    for (let id = 0; id < (levels?.length ?? 0); id++) {
      if (levels[id] !== OUTSIDE)
        this.update(id)
    }
  }

  /** Puts a shape where it is now. */
  public update(id: NodeId): void {
    const { x, y, boundsX, boundsY } = this._shapes
    const size = Math.max(boundsX[id], boundsY[id]) * 2
    // Also false for NaN. A shape without a size touches nothing.
    const isInside = size > 0 && size <= this._cellSize * 2 ** MAX_LEVEL && Math.abs(x[id]) < 1e12 && Math.abs(y[id]) < 1e12
    if (!isInside) {
      this.remove(id)
      return
    }

    const level = 32 - Math.clz32(Math.ceil(size / this._cellSize) - 1)
    const cellSize = this._cellSize * 2 ** level
    const cellX = Math.floor(x[id] / cellSize) | 0
    const cellY = Math.floor(y[id] / cellSize) | 0
    if (this._level[id] === level && this._cellX[id] === cellX && this._cellY[id] === cellY)
      return

    this.remove(id)
    this._level[id] = level
    this._cellX[id] = cellX
    this._cellY[id] = cellY
    this._member[id] = this._members[level].push(id) - 1
    const bucket = this._bucket(level, cellX, cellY)
    const head = this._heads[bucket]
    this._next[id] = head
    this._previous[id] = NO_NODE
    if (head !== NO_NODE)
      this._previous[head] = id
    this._heads[bucket] = id
  }

  /** Whether a shape can be found: one without a size cannot. */
  public has(id: NodeId): boolean {
    return this._level[id] !== OUTSIDE
  }

  public remove(id: NodeId): void {
    const level = this._level[id]
    if (level === OUTSIDE)
      return
    const next = this._next[id]
    const previous = this._previous[id]
    if (previous === NO_NODE)
      this._heads[this._bucket(level, this._cellX[id], this._cellY[id])] = next
    else
      this._next[previous] = next
    if (next !== NO_NODE)
      this._previous[next] = previous
    this._level[id] = OUTSIDE
    // The last one takes its place in the list.
    const members = this._members[level]
    const last = members.pop()!
    if (last !== id) {
      members[this._member[id]] = last
      this._member[last] = this._member[id]
    }
  }

  /**
   * Finds the shapes near a box that moves in a straight line, given by its center and its half size.
   * The result is in `found`: each shape once, some of them a little too far.
   */
  public search(fromX: number, fromY: number, toX: number, toY: number, halfWidth: number, halfHeight: number): void {
    this.found.length = 0
    // Also stops NaN and infinity, which would loop forever.
    if (!(Math.abs(fromX) + Math.abs(fromY) + Math.abs(toX) + Math.abs(toY) + halfWidth + halfHeight < 1e12))
      return

    const left = Math.min(fromX, toX) - halfWidth
    const right = Math.max(fromX, toX) + halfWidth
    const top = Math.min(fromY, toY) - halfHeight
    const bottom = Math.max(fromY, toY) + halfHeight
    const slope = toX === fromX ? 0 : (toY - fromY) / (toX - fromX)
    this._fromX = fromX
    this._fromY = fromY
    this._lineX = toX - fromX
    this._lineY = toY - fromY
    this._lineReach = halfWidth * Math.abs(this._lineY) + halfHeight * Math.abs(this._lineX)

    for (let level = 0; level <= MAX_LEVEL; level++) {
      const members = this._members[level]
      if (members.length === 0)
        continue
      const size = this._cellSize * 2 ** level
      const reach = size / 2
      const firstX = Math.floor((left - reach) / size)
      const lastX = Math.floor((right + reach) / size)
      const firstY = Math.floor((top - reach) / size)
      const lastY = Math.floor((bottom + reach) / size)
      // Looks at every shape of the grid, when there are fewer of them than cells to visit.
      if ((lastX - firstX + 1) * (lastY - firstY + 1) > members.length) {
        for (let i = 0; i < members.length; i++)
          this._keep(members[i], left, right, top, bottom)
        continue
      }

      for (let cellX = firstX; cellX <= lastX; cellX++) {
        let startY = firstY
        let endY = lastY
        if (slope !== 0 && lastX - firstX > 2) {
          // A long diagonal: only the rows that the box crosses in this column.
          const enterX = clamp(cellX * size - reach - halfWidth, fromX, toX)
          const leaveX = clamp((cellX + 1) * size + reach + halfWidth, fromX, toX)
          const enterY = fromY + (enterX - fromX) * slope
          const leaveY = fromY + (leaveX - fromX) * slope
          startY = Math.floor((Math.min(enterY, leaveY) - halfHeight - reach) / size)
          endY = Math.floor((Math.max(enterY, leaveY) + halfHeight + reach) / size)
        }
        for (let cellY = startY; cellY <= endY; cellY++)
          this._visit(level, cellX | 0, cellY | 0, left, right, top, bottom)
      }
    }
  }

  private _visit(level: number, cellX: number, cellY: number, left: number, right: number, top: number, bottom: number): void {
    let id = this._heads[this._bucket(level, cellX, cellY)]
    while (id !== NO_NODE) {
      // Other cells can share the bucket.
      if (this._cellX[id] === cellX && this._cellY[id] === cellY && this._level[id] === level)
        this._keep(id, left, right, top, bottom)
      id = this._next[id]
    }
  }

  private _keep(id: NodeId, left: number, right: number, top: number, bottom: number): void {
    const { x, y, boundsX, boundsY } = this._shapes
    if (x[id] - boundsX[id] > right || x[id] + boundsX[id] < left || y[id] - boundsY[id] > bottom || y[id] + boundsY[id] < top)
      return
    // On a diagonal, most of the shapes between the two ends are away from the line.
    if (this._lineX === 0 || this._lineY === 0) {
      this.found.push(id)
      return
    }
    const away = Math.abs((x[id] - this._fromX) * this._lineY - (y[id] - this._fromY) * this._lineX)
    if (away <= this._lineReach + boundsX[id] * Math.abs(this._lineY) + boundsY[id] * Math.abs(this._lineX))
      this.found.push(id)
  }

  private _bucket(level: number, cellX: number, cellY: number): number {
    const hash = Math.imul(cellX, 73856093) ^ Math.imul(cellY, 19349663) ^ Math.imul(level, 83492791)
    return (hash ^ (hash >>> 15)) & (this._heads.length - 1)
  }
}

function clamp(value: number, a: number, b: number): number {
  return Math.max(Math.min(a, b), Math.min(Math.max(a, b), value))
}
