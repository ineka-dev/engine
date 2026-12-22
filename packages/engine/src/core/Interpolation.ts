import type { NodeId } from '../types/node'
import type { Engine } from './Engine'
import { Transform } from '../traits/Transform'

const LOCAL = ['x', 'y', 'rotation', 'scaleX', 'scaleY'] as const
const WORLD = ['worldX', 'worldY', 'worldRotation', 'worldScaleX', 'worldScaleY'] as const

type Columns = Record<typeof LOCAL[number], Float32Array>

function createColumns(capacity: number, previous?: Columns): Columns {
  const columns = {} as Columns
  for (const key of LOCAL) {
    columns[key] = new Float32Array(capacity)
    if (previous)
      columns[key].set(previous[key])
  }
  return columns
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
  private _world: Float32Array[] = []
  private _moved: NodeId[] = []

  constructor(private readonly _engine: Engine) {
    const capacity = _engine.graph.maxNodes
    this._previous = createColumns(capacity)
    this._current = createColumns(capacity)
    this._shown = createColumns(capacity)

    // Before its first step, a node has no other position than its own.
    _engine.get(Transform).onAdd(nodeId => this.snap(nodeId))
  }

  /** Forgets where a node was, so that it is shown where it is now. */
  public snap(nodeId: NodeId): void {
    if (!this._engine.has(nodeId, Transform))
      return
    this._resize()
    const { data } = this._engine.get(Transform)
    for (const key of LOCAL)
      this._previous[key][nodeId] = data[key][nodeId]
  }

  public beforeStep(): void {
    this._save(this._previous)
  }

  public afterStep(): void {
    this._save(this._current)
  }

  /** Moves the nodes to where they are shown. */
  public apply(alpha: number): void {
    this._resize()
    const { data, activeNodes, activeNodeCount } = this._engine.get(Transform)
    const [previous, current, shown, moved] = [this._previous, this._current, this._shown, this._moved]

    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      let hasMoved = false
      for (const key of LOCAL) {
        const value = data[key][id]
        if (value !== current[key][id]) {
          hasMoved = false
          break
        }
        hasMoved ||= value !== previous[key][id]
      }
      if (hasMoved)
        moved.push(id)
    }
    if (moved.length === 0)
      return

    this._world = WORLD.map(key => data[key].slice())
    for (const id of moved) {
      for (const key of LOCAL) {
        const from = previous[key][id]
        let change = current[key][id] - from
        // The short way around, for angles kept between -PI and PI.
        if (key === 'rotation')
          change -= Math.PI * 2 * Math.round(change / (Math.PI * 2))
        shown[key][id] = data[key][id] = from + change * alpha
      }
    }
    this._engine.updateWorldTransforms()
  }

  /** Puts the real positions back. */
  public restore(): void {
    if (this._moved.length === 0)
      return
    const transform = this._engine.get(Transform)
    const { data } = transform
    for (const id of this._moved) {
      if (!transform.hasNode(id))
        continue
      for (const key of LOCAL) {
        // What a render system has changed since is kept.
        if (data[key][id] === this._shown[key][id])
          data[key][id] = this._current[key][id]
      }
    }
    WORLD.forEach((key, index) => data[key].set(this._world[index]))
    this._moved.length = 0
  }

  private _save(columns: Columns): void {
    this._resize()
    const { data } = this._engine.get(Transform)
    for (const key of LOCAL)
      columns[key].set(data[key])
  }

  private _resize(): void {
    const capacity = this._engine.graph.maxNodes
    if (this._previous.x.length === capacity)
      return
    this._previous = createColumns(capacity, this._previous)
    this._current = createColumns(capacity, this._current)
    this._shown = createColumns(capacity, this._shown)
  }
}
