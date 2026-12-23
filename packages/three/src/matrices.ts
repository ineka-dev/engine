import type { Engine, NodeId } from '@ineka/engine'
import type { Placement } from './transform3d'
import { NO_NODE } from '@ineka/engine'
import { getPlacement, writeLocalMatrix } from './transform3d'

/**
 * The world matrices of the nodes of one frame, 16 numbers for each. They are computed for the nodes
 * that ask for one, and only once when several nodes have the same parent.
 */
export class WorldMatrices {
  public values: Float32Array = new Float32Array(0)
  /** The ones of the frame before, when `begin` was asked to keep them. */
  public before: Float32Array = new Float32Array(0)
  /** The frame in which each one was computed. */
  private _computedAt = new Uint32Array(0)
  private _frame = 0
  private readonly _local = new Float32Array(16)

  private readonly _placement: Placement

  constructor(private readonly _engine: Engine) {
    this._placement = getPlacement(_engine)
  }

  /** Forgets the ones of the last frame, or keeps them in `before`. */
  public begin(keepsLast = false): void {
    const { maxNodes } = this._engine.graph
    if (keepsLast) {
      const last = this.values
      this.values = this.before.length === last.length ? this.before : new Float32Array(last.length)
      this.before = last
    }
    if (this._computedAt.length < maxNodes) {
      this.values = new Float32Array(maxNodes * 16)
      if (keepsLast)
        this.before = extend(this.before, new Float32Array(maxNodes * 16))
      this._computedAt = new Uint32Array(maxNodes)
      this._frame = 0
    }
    this._frame++
  }

  /** Whether a node had a matrix in the last frame. */
  public isComputed(nodeId: NodeId): boolean {
    return this._frame > 0 && this._computedAt[nodeId] === this._frame
  }

  /** Computes the matrix of a node that has a Transform. Returns where it is in `values`. */
  public compute(nodeId: NodeId): number {
    const offset = nodeId * 16
    if (this._computedAt[nodeId] === this._frame)
      return offset
    this._computedAt[nodeId] = this._frame

    const ancestors = this._engine.graph.parent
    let parent = ancestors[nodeId]
    while (parent !== NO_NODE && !this._placement.flat.hasNode(parent))
      parent = ancestors[parent]
    if (parent === NO_NODE) {
      writeLocalMatrix(this._placement, nodeId, this.values, offset)
      return offset
    }
    const parentOffset = this.compute(parent)
    writeLocalMatrix(this._placement, nodeId, this._local, 0)
    multiply(this.values, parentOffset, this._local, this.values, offset)
    return offset
  }
}

/** The values of an array in a larger one. */
export function extend<T extends { set: (values: T) => void }>(values: T, larger: T): T {
  larger.set(values)
  return larger
}

/** Multiplies two matrices that only move, turn and scale: their last row is always 0, 0, 0, 1. */
function multiply(a: Float32Array, start: number, b: Float32Array, target: Float32Array, offset: number): void {
  const [a0, a1, a2] = [a[start], a[start + 1], a[start + 2]]
  const [a4, a5, a6] = [a[start + 4], a[start + 5], a[start + 6]]
  const [a8, a9, a10] = [a[start + 8], a[start + 9], a[start + 10]]
  for (let column = 0; column < 16; column += 4) {
    const [x, y, z] = [b[column], b[column + 1], b[column + 2]]
    target[offset + column] = a0 * x + a4 * y + a8 * z
    target[offset + column + 1] = a1 * x + a5 * y + a9 * z
    target[offset + column + 2] = a2 * x + a6 * y + a10 * z
    target[offset + column + 3] = 0
  }
  target[offset + 12] += a[start + 12]
  target[offset + 13] += a[start + 13]
  target[offset + 14] += a[start + 14]
  target[offset + 15] = 1
}
