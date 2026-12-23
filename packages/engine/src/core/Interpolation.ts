import type { NodeId } from '../types/node'
import type { Engine } from './Engine'
import type { TraitInstance } from './Trait'
import { Transform } from '../traits/Transform'

const TURN = Math.PI * 2

/** What a field that is smoothed is stored in. */
type Values = Float32Array | Float64Array

/** Copies the values of the first nodes. */
function copy(from: Values, to: Values, count: number): void {
  to.set(from.subarray(0, count))
}

// The loops below go through one field at a time, and read its arrays directly: looking a field up
// by its key for each node is many times slower.

/** Marks the nodes for which two arrays differ. Returns whether there is one. */
function markChanged(ids: Int32Array, count: number, a: Values, b: Values, marks: Uint8Array): boolean {
  let hasChanged = false
  for (let i = 0; i < count; i++) {
    const id = ids[i]
    if (a[id] !== b[id]) {
      marks[id] = 1
      hasChanged = true
    }
  }
  return hasChanged
}

/** One field of a trait, with an array for each moment. */
interface Track {
  readonly key: string
  readonly isAngle: boolean
  /** Before the last fixed step. */
  previous: Values
  /** After the last fixed step. */
  current: Values
  /** What is shown, to tell apart what a render system has changed. `NaN` for what is left alone. */
  shown: Values
  /** Whether the last fixed step has changed it for some node: there is nothing to do otherwise. */
  hasChanged: boolean
}

/** Writes the values between two steps, where nothing else has written since the last one. */
function mix(ids: Int32Array, count: number, { previous, current, shown }: Track, alpha: number, values: Values): void {
  for (let i = 0; i < count; i++) {
    const id = ids[i]
    const real = current[id]
    if (values[id] !== real) {
      shown[id] = Number.NaN
      continue
    }
    const from = previous[id]
    values[id] = from + (real - from) * alpha
    // Read again: the array may have rounded it.
    shown[id] = values[id]
  }
}

/** The same for angles, the short way around, for the ones kept between -PI and PI. */
function mixAngles(ids: Int32Array, count: number, { previous, current, shown }: Track, alpha: number, values: Values): void {
  for (let i = 0; i < count; i++) {
    const id = ids[i]
    const real = current[id]
    if (values[id] !== real) {
      shown[id] = Number.NaN
      continue
    }
    const from = previous[id]
    const change = real - from
    values[id] = from + (change - TURN * Math.round(change / TURN)) * alpha
    shown[id] = values[id]
  }
}

/** Puts the real values back, except where a render system has written another one than what is shown. */
function unmix(ids: Int32Array, count: number, { current, shown }: Track, values: Values): void {
  for (let i = 0; i < count; i++) {
    const id = ids[i]
    if (values[id] === shown[id])
      values[id] = current[id]
  }
}

/** Smooths the fields of one trait. Each field is on its own: turning a node on each frame does not stop its moves. */
class SmoothTrait {
  /** Whether it shows other values than the real ones, until `restore`. */
  public isApplied = false

  private readonly _tracks: readonly Track[]
  /** The nodes that the last fixed step has changed, at the start of the array. */
  private _moved: Int32Array
  private _movedCount = 0
  /** Always zeros between two calls. */
  private _marks: Uint8Array
  /** Above the highest ID that ever had the trait: nothing has to be copied from there on. */
  private _end = 0

  constructor(private readonly _trait: TraitInstance, capacity: number) {
    this._tracks = Object.entries(_trait.def.interpolate!).map(([key, kind]) => ({
      key,
      isAngle: kind === 'angle',
      previous: this._createValues(key, capacity),
      current: this._createValues(key, capacity),
      shown: this._createValues(key, capacity),
      hasChanged: false,
    }))
    this._moved = new Int32Array(capacity)
    this._marks = new Uint8Array(capacity)

    // Before its first step, a node has no other state than its own.
    _trait.onAdd(nodeId => this.snap(nodeId))
  }

  /** The length of what is worth copying. */
  public get end(): number { return this._end }

  public snap(nodeId: NodeId): void {
    if (!this._trait.hasNode(nodeId))
      return
    this._end = Math.max(this._end, nodeId + 1)
    this._resize()
    for (const { key, previous } of this._tracks)
      previous[nodeId] = this._read(key)[nodeId]
  }

  public beforeStep(): void {
    this._resize()
    for (const { key, previous } of this._tracks)
      copy(this._read(key), previous, this._end)
  }

  /** Looks for what has changed once per step and not on each frame: when nothing does, frames have nothing to do. */
  public afterStep(): void {
    this._resize()
    this._movedCount = 0
    const { activeNodes, activeNodeCount } = this._trait
    const [marks, moved] = [this._marks, this._moved]
    let hasMoved = false
    for (const track of this._tracks) {
      copy(this._read(track.key), track.current, this._end)
      track.hasChanged = markChanged(activeNodes, activeNodeCount, track.previous, track.current, marks)
      hasMoved ||= track.hasChanged
    }
    if (!hasMoved)
      return

    let count = 0
    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      if (marks[id] !== 0) {
        marks[id] = 0
        moved[count++] = id
      }
    }
    this._movedCount = count
  }

  /** Writes the values to show. */
  public apply(alpha: number): void {
    if (this._movedCount === 0)
      return
    this._resize()
    this.isApplied = true
    for (const track of this._tracks) {
      if (track.hasChanged)
        (track.isAngle ? mixAngles : mix)(this._moved, this._movedCount, track, alpha, this._read(track.key))
    }
  }

  /** Puts the real values back. */
  public restore(): void {
    if (!this.isApplied)
      return
    this.isApplied = false
    // The arrays are read again: they were replaced if a render system has made the graph grow.
    for (const track of this._tracks) {
      if (track.hasChanged)
        unmix(this._moved, this._movedCount, track, this._read(track.key))
    }
  }

  private _read(key: string): Values {
    return this._trait.data[key] as Values
  }

  private _createValues(key: string, capacity: number, from?: Values): Values {
    // Of the same kind as the field: a value that loses digits would look like a changed one.
    const values = new (this._read(key).constructor as new (length: number) => Values)(capacity)
    if (from)
      values.set(from)
    return values
  }

  private _resize(): void {
    const capacity = this._trait.activeNodes.length
    if (this._marks.length === capacity)
      return
    for (const track of this._tracks) {
      track.previous = this._createValues(track.key, capacity, track.previous)
      track.current = this._createValues(track.key, capacity, track.current)
      track.shown = this._createValues(track.key, capacity, track.shown)
    }
    this._marks = new Uint8Array(capacity)
    const moved = this._moved
    this._moved = new Int32Array(capacity)
    this._moved.set(moved)
  }
}

const WORLD_FIELDS = ['worldX', 'worldY', 'worldRotation', 'worldScaleX', 'worldScaleY'] as const

/**
 * Shows what `fixed-step` systems change where it is between two steps, for the fields that a trait
 * names in its `interpolate` option.
 *
 * Fixed steps and frames do not run at the same rate: without this, a node moves on some frames
 * and not on others. While the `render` phase runs, these fields hold the values to show.
 * They are put back right after, so the game logic only ever sees the real ones.
 *
 * What changed outside of fixed steps is already up to date, and is left alone.
 */
export class Interpolation {
  private readonly _traits = new Map<number, SmoothTrait>()
  private readonly _transform: SmoothTrait
  /** The real world transforms, while the ones to show take their place. */
  private _world: Float32Array[] = []
  /** How many of them were saved. */
  private _worldEnd = 0

  constructor(private readonly _engine: Engine) {
    this._transform = this.follow(_engine.get(Transform))
  }

  /** Smooths the fields that a trait names. Called once for each trait, before a node has it. */
  public follow(trait: TraitInstance): SmoothTrait {
    const smooth = new SmoothTrait(trait, this._engine.graph.maxNodes)
    this._traits.set(trait.def.id, smooth)
    return smooth
  }

  /** Forgets how a node was, so that it is shown as it is now. */
  public snap(nodeId: NodeId): void {
    for (const trait of this._traits.values())
      trait.snap(nodeId)
  }

  public beforeStep(): void {
    for (const trait of this._traits.values())
      trait.beforeStep()
  }

  public afterStep(): void {
    for (const trait of this._traits.values())
      trait.afterStep()
  }

  /** Moves the nodes to where they are shown. */
  public apply(alpha: number): void {
    for (const trait of this._traits.values())
      trait.apply(alpha)
    if (this._transform.isApplied) {
      this._saveWorld()
      this._engine.updateWorldTransforms()
    }
  }

  /** Puts the real values back. */
  public restore(): void {
    const isMoved = this._transform.isApplied
    for (const trait of this._traits.values())
      trait.restore()
    if (!isMoved)
      return
    // All of them: a render system may have computed the ones of nodes that did not move.
    const { data } = this._engine.get(Transform)
    WORLD_FIELDS.forEach((key, i) => copy(this._world[i], data[key], this._worldEnd))
  }

  private _saveWorld(): void {
    const { data } = this._engine.get(Transform)
    if (this._world[0]?.length !== data.worldX.length)
      this._world = WORLD_FIELDS.map(() => new Float32Array(data.worldX.length))
    this._worldEnd = this._transform.end
    WORLD_FIELDS.forEach((key, i) => copy(data[key], this._world[i], this._worldEnd))
  }
}
