import type { NodeId } from '../types/node'
import type { Engine } from './Engine'
import { Transform } from '../traits/Transform'

const TURN = Math.PI * 2

/**
 * One array per field. The loops below read them directly and go through one field at a time:
 * looking a field up by its key for each node is many times slower.
 */
interface Columns {
  x: Float32Array
  y: Float32Array
  rotation: Float32Array
  scaleX: Float32Array
  scaleY: Float32Array
}

function createColumns(capacity: number, previous?: Columns): Columns {
  const create = (values?: Float32Array): Float32Array => {
    const column = new Float32Array(capacity)
    if (values)
      column.set(values)
    return column
  }
  return {
    x: create(previous?.x),
    y: create(previous?.y),
    rotation: create(previous?.rotation),
    scaleX: create(previous?.scaleX),
    scaleY: create(previous?.scaleY),
  }
}

/** Copies the values of the first nodes. */
function copy(from: Float32Array, to: Float32Array, count: number): void {
  to.set(from.subarray(0, count))
}

/** Writes the values between two steps. */
function mix(ids: Int32Array, count: number, from: Float32Array, to: Float32Array, alpha: number, target: Float32Array): void {
  for (let i = 0; i < count; i++) {
    const id = ids[i]
    target[id] = from[id] + (to[id] - from[id]) * alpha
  }
}

/** The same for angles, the short way around, for the ones kept between -PI and PI. */
function mixAngles(ids: Int32Array, count: number, from: Float32Array, to: Float32Array, alpha: number, target: Float32Array): void {
  for (let i = 0; i < count; i++) {
    const id = ids[i]
    const change = to[id] - from[id]
    target[id] = from[id] + (change - TURN * Math.round(change / TURN)) * alpha
  }
}

/** Puts the real values back, except where a render system has written another one than what is shown. */
function unmix(ids: Int32Array, count: number, real: Float32Array, shown: Float32Array, target: Float32Array): void {
  for (let i = 0; i < count; i++) {
    const id = ids[i]
    if (target[id] === shown[id])
      target[id] = real[id]
  }
}

/**
 * Shows what `fixed-step` systems move where it is between two steps.
 *
 * Fixed steps and frames do not run at the same rate: without this, a node moves on some frames
 * and not on others. While the `render` phase runs, `Transform` holds the positions to show.
 * They are put back right after, so the game logic only ever sees the real ones.
 *
 * What moved outside of fixed steps is already up to date, and is left alone.
 */
export class Interpolation {
  /** Before the last fixed step. */
  private _previous: Columns
  /** After the last fixed step. */
  private _current: Columns
  /** What is shown, to tell apart what a render system has changed. */
  private _shown: Columns
  /** The real world transforms, while the ones to show take their place. */
  private _world: Columns

  /** The nodes that the last fixed step has moved, at the start of the array. */
  private _moved: Int32Array
  private _movedCount = 0
  /** Whether it has turned or scaled some of them: there is nothing to write in these fields otherwise. */
  private _hasTurned = false
  private _hasScaled = false
  /** Those of the moved nodes that are shown at another place, until `restore`. */
  private _drawn: Int32Array
  private _drawnCount = 0

  /** Above the highest ID that ever had a Transform: nothing has to be copied from there on. */
  private _end = 0
  /** The value of `_end` when the world transforms were saved. */
  private _worldEnd = 0

  constructor(private readonly _engine: Engine) {
    const capacity = _engine.graph.maxNodes
    this._previous = createColumns(capacity)
    this._current = createColumns(capacity)
    this._shown = createColumns(capacity)
    this._world = createColumns(capacity)
    this._moved = new Int32Array(capacity)
    this._drawn = new Int32Array(capacity)

    // Before its first step, a node has no other position than its own.
    _engine.get(Transform).onAdd((nodeId) => {
      this._end = Math.max(this._end, nodeId + 1)
      this.snap(nodeId)
    })
  }

  /** Forgets where a node was, so that it is shown where it is now. */
  public snap(nodeId: NodeId): void {
    if (!this._engine.has(nodeId, Transform))
      return
    this._resize()
    const { data } = this._engine.get(Transform)
    const previous = this._previous
    previous.x[nodeId] = data.x[nodeId]
    previous.y[nodeId] = data.y[nodeId]
    previous.rotation[nodeId] = data.rotation[nodeId]
    previous.scaleX[nodeId] = data.scaleX[nodeId]
    previous.scaleY[nodeId] = data.scaleY[nodeId]
  }

  public beforeStep(): void {
    this._resize()
    this._save(this._previous)
  }

  public afterStep(): void {
    this._resize()
    this._save(this._current)
    this._findMoved()
  }

  /** Moves the nodes to where they are shown. */
  public apply(alpha: number): void {
    if (this._movedCount === 0)
      return
    this._resize()
    this._findDrawn()
    if (this._drawnCount === 0)
      return

    const { data } = this._engine.get(Transform)
    const world = this._world
    const end = this._worldEnd = this._end
    copy(data.worldX, world.x, end)
    copy(data.worldY, world.y, end)
    copy(data.worldRotation, world.rotation, end)
    copy(data.worldScaleX, world.scaleX, end)
    copy(data.worldScaleY, world.scaleY, end)

    const [previous, current, drawn, count] = [this._previous, this._current, this._drawn, this._drawnCount]
    mix(drawn, count, previous.x, current.x, alpha, data.x)
    mix(drawn, count, previous.y, current.y, alpha, data.y)
    if (this._hasTurned)
      mixAngles(drawn, count, previous.rotation, current.rotation, alpha, data.rotation)
    if (this._hasScaled) {
      mix(drawn, count, previous.scaleX, current.scaleX, alpha, data.scaleX)
      mix(drawn, count, previous.scaleY, current.scaleY, alpha, data.scaleY)
    }
    this._save(this._shown)
    this._engine.updateWorldTransforms()
  }

  /** Puts the real positions back. */
  public restore(): void {
    if (this._drawnCount === 0)
      return
    // Read again: the arrays were replaced if a render system has made the graph grow.
    const { data } = this._engine.get(Transform)
    const [current, shown, drawn, count] = [this._current, this._shown, this._drawn, this._drawnCount]
    unmix(drawn, count, current.x, shown.x, data.x)
    unmix(drawn, count, current.y, shown.y, data.y)
    if (this._hasTurned)
      unmix(drawn, count, current.rotation, shown.rotation, data.rotation)
    if (this._hasScaled) {
      unmix(drawn, count, current.scaleX, shown.scaleX, data.scaleX)
      unmix(drawn, count, current.scaleY, shown.scaleY, data.scaleY)
    }
    this._drawnCount = 0

    // All of them: a render system may have computed the ones of nodes that did not move.
    const [world, end] = [this._world, this._worldEnd]
    copy(world.x, data.worldX, end)
    copy(world.y, data.worldY, end)
    copy(world.rotation, data.worldRotation, end)
    copy(world.scaleX, data.worldScaleX, end)
    copy(world.scaleY, data.worldScaleY, end)
  }

  /** Once per step and not on each frame: when nothing moves, frames then have nothing to look at. */
  private _findMoved(): void {
    const { activeNodes, activeNodeCount } = this._engine.get(Transform)
    const [previous, current, moved] = [this._previous, this._current, this._moved]
    let count = 0
    let hasTurned = false
    let hasScaled = false
    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      const isTurned = current.rotation[id] !== previous.rotation[id]
      const isScaled = current.scaleX[id] !== previous.scaleX[id] || current.scaleY[id] !== previous.scaleY[id]
      if (isTurned || isScaled || current.x[id] !== previous.x[id] || current.y[id] !== previous.y[id])
        moved[count++] = id
      if (isTurned)
        hasTurned = true
      if (isScaled)
        hasScaled = true
    }
    this._movedCount = count
    this._hasTurned = hasTurned
    this._hasScaled = hasScaled
  }

  /** Leaves out what was destroyed, snapped, or moved by something else since the step. */
  private _findDrawn(): void {
    const transform = this._engine.get(Transform)
    const { x, y, rotation, scaleX, scaleY } = transform.data
    const [previous, current, moved, movedCount, drawn] = [this._previous, this._current, this._moved, this._movedCount, this._drawn]
    let count = 0
    for (let i = 0; i < movedCount; i++) {
      const id = moved[i]
      const isWhereStepLeftIt = x[id] === current.x[id]
        && y[id] === current.y[id]
        && rotation[id] === current.rotation[id]
        && scaleX[id] === current.scaleX[id]
        && scaleY[id] === current.scaleY[id]
      if (!isWhereStepLeftIt || !transform.hasNode(id))
        continue
      if (x[id] !== previous.x[id]
        || y[id] !== previous.y[id]
        || rotation[id] !== previous.rotation[id]
        || scaleX[id] !== previous.scaleX[id]
        || scaleY[id] !== previous.scaleY[id]) {
        drawn[count++] = id
      }
    }
    this._drawnCount = count
  }

  private _save(columns: Columns): void {
    const { data } = this._engine.get(Transform)
    copy(data.x, columns.x, this._end)
    copy(data.y, columns.y, this._end)
    copy(data.rotation, columns.rotation, this._end)
    copy(data.scaleX, columns.scaleX, this._end)
    copy(data.scaleY, columns.scaleY, this._end)
  }

  private _resize(): void {
    const capacity = this._engine.graph.maxNodes
    if (this._previous.x.length === capacity)
      return
    this._previous = createColumns(capacity, this._previous)
    this._current = createColumns(capacity, this._current)
    this._shown = createColumns(capacity, this._shown)
    this._world = createColumns(capacity, this._world)
    const [moved, drawn] = [this._moved, this._drawn]
    this._moved = new Int32Array(capacity)
    this._moved.set(moved)
    this._drawn = new Int32Array(capacity)
    this._drawn.set(drawn)
  }
}
