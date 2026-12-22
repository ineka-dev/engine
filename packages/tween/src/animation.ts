import type { NodeId, TraitDefinition, TraitInstance } from '@ineka/engine'
import type { Easing } from './easing'
import type { Player } from './player'
import { EngineError } from '@ineka/engine'
import { linear } from './easing'
import { assertNumber, Playback, PLAYING } from './playback'

/** Absorbs rounding: 60 frames of 1/60 s must make one second. */
const EPSILON = 1e-9

export interface TweenOptions {
  /** How long it takes, in seconds of game time. */
  duration: number
  /** The seconds to wait before it starts. */
  delay?: number
  /** @default linear */
  ease?: Easing
  /** How many more times to play it. `Infinity` never ends. */
  repeat?: number
  /** Come back on every second play, instead of starting again from the first value. */
  yoyo?: boolean
  /** Called after each change. */
  onUpdate?: () => void
  /** Called once the end is reached, and not when it was stopped before. */
  onComplete?: () => void
}

/** Time that goes from 0 to 1. On its own, it is a wait. */
export class Animation extends Playback {
  protected hasStarted: boolean = false
  private _delay: number
  private readonly _duration: number
  private readonly _ease: Easing
  private readonly _isYoyo: boolean
  private readonly _onUpdate?: () => void
  /** The time since this play has started. */
  private _elapsed: number = 0
  private _repeat: number
  private _isBackward: boolean = false

  constructor(player: Player, nodeId: NodeId | null, options: TweenOptions) {
    const { duration, delay = 0, ease = linear, repeat = 0, yoyo = false } = options
    assertNumber(player, 'duration', duration, 0)
    assertNumber(player, 'delay', delay, 0)
    if (!(repeat >= 0))
      assertNumber(player, 'repeat', repeat, 0)

    super(player, nodeId, options.onComplete)
    this._delay = delay
    this._duration = duration
    this._ease = ease
    this._repeat = Math.floor(repeat)
    this._isYoyo = yoyo
    this._onUpdate = options.onUpdate
  }

  /** Starts right away when there is nothing to wait for. */
  public startNow(): this {
    if (this._delay === 0 && this.isActive)
      this._start()
    return this
  }

  public advance(delta: number): number {
    if (!this.isPlaying || (delta === 0 && this._delay + this._duration > 0))
      return PLAYING

    if (!this.hasStarted) {
      this._delay -= delta
      if (this._delay > EPSILON)
        return PLAYING
      delta = Math.max(0, -this._delay)
      this._start()
    }

    this._elapsed += delta
    const plays = this._duration === 0 ? Infinity : Math.floor((this._elapsed + EPSILON) / this._duration)
    if (this._duration === 0 || plays > this._repeat) {
      const left = this._duration === 0 ? this._elapsed : Math.max(0, this._elapsed - this._duration * (this._repeat + 1))
      this._goToEnd()
      return left
    }

    if (plays > 0) {
      this._elapsed = Math.max(0, this._elapsed - plays * this._duration)
      this._repeat -= plays
      this._isBackward = this._isYoyo && (plays % 2 === 1) !== this._isBackward
    }
    const progress = this._elapsed / this._duration
    this.write(this._ease(this._isBackward ? 1 - progress : progress))
    this._onUpdate?.()
    return PLAYING
  }

  public finish(): void {
    if (!this.isActive)
      return
    if (!this.hasStarted)
      this._start()
    this._goToEnd()
  }

  /** Called once, when the delay is over. */
  protected start(): void {}

  /** Applies the progress: exactly 0 or 1 at the ends. */
  protected write(_progress: number): void {}

  private _start(): void {
    this.hasStarted = true
    this.start()
  }

  private _goToEnd(): void {
    // Without an end, it is the one of a play forward.
    const endsBackward = this._isYoyo && Number.isFinite(this._repeat) && (this._repeat % 2 === 1) !== this._isBackward
    this.write(endsBackward ? 0 : 1)
    this._onUpdate?.()
    this.end('finished')
  }
}

export class ValueAnimation extends Animation {
  constructor(player: Player, private readonly _from: number, private readonly _to: number, private readonly _callback: (value: number) => void, options: ValueTweenOptions) {
    assertNumber(player, 'from', _from)
    assertNumber(player, 'to', _to)
    super(player, options.node ?? null, options)
  }

  protected override write(progress: number): void {
    this._callback(mix(this._from, this._to, progress))
  }
}

export class TraitAnimation extends Animation {
  public override readonly trait: TraitInstance
  private _keys: string[]
  private _from: number[] = []
  private _to: number[]

  constructor(player: Player, private readonly _node: NodeId, def: TraitDefinition<any>, to: Record<string, number | undefined>, options: TweenOptions) {
    const keys = Object.keys(to).filter(key => to[key] !== undefined)
    for (const key of keys) {
      const column = def.columns.find(column => column.key === key)
      if (column?.kind !== 'number' || column.isNodeRef)
        throw new EngineError(player.engine, 'ENGINE:FAILURE', `Cannot start a tween: ${def.name}.${key} is not a number field`)
      assertNumber(player, `${def.name}.${key}`, to[key]!)
    }
    if (player.engine.graph.isValid(_node) && !player.engine.has(_node, def))
      throw new EngineError(player.engine, 'NODE:FAILURE', `Cannot start a tween: node ${_node} does not have the trait ${def.name}`)

    super(player, _node, options)
    this.trait = player.engine.get(def)
    this._keys = keys
    this._to = keys.map(key => to[key]!)
    player.watch(this.trait)
  }

  protected override start(): void {
    for (const other of [...this.player.getByNode(this._node)]) {
      if (other !== this && other instanceof TraitAnimation && other.trait === this.trait && other.hasStarted)
        other._release(this._keys)
    }
    this._from = this._keys.map(key => this.trait.data[key][this._node])
  }

  protected override write(progress: number): void {
    const { data } = this.trait
    for (let i = 0; i < this._keys.length; i++)
      data[this._keys[i]][this._node] = mix(this._from[i], this._to[i], progress)
  }

  /** Leaves some fields to a newer tween. */
  private _release(keys: readonly string[]): void {
    const kept = this._keys.map((_, index) => index).filter(index => !keys.includes(this._keys[index]))
    if (kept.length === this._keys.length)
      return
    this._from = kept.map(index => this._from[index])
    this._to = kept.map(index => this._to[index])
    this._keys = kept.map(index => this._keys[index])
    if (kept.length === 0)
      this.stop()
  }
}

export interface ValueTweenOptions extends Omit<TweenOptions, 'onUpdate'> {
  /** Stop when this node is destroyed. */
  node?: NodeId
}

function mix(from: number, to: number, progress: number): number {
  // Computing the end could miss it by a rounding error.
  return progress === 1 ? to : from + (to - from) * progress
}
