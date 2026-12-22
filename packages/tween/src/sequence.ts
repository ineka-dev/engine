import type { NodeId } from '@ineka/engine'
import type { Tween } from './playback'
import type { Player } from './player'
import { assertNumber, Playback, PLAYING } from './playback'

/**
 * Starts one step of a sequence. The next step comes when everything that it returns is finished:
 * return an array to play several tweens together, or nothing to go on at once.
 */
export type SequenceStep = () => Tween | Tween[] | void

export interface SequenceOptions {
  /** How many more times to play it. `Infinity` never ends. */
  repeat?: number
  /** Stop when this node is destroyed. Set it when the steps use a node. */
  node?: NodeId
  /** Called once the last step is finished, and not when it was stopped before. */
  onComplete?: () => void
}

export class Sequence extends Playback {
  private _repeat: number
  private _next: number = 0
  private _current: Playback[] = []
  /** Whether the steps have taken some time since the first one. */
  private _hasLasted: boolean = false
  private _isStarting: boolean = false
  private _isStopRequested: boolean = false

  constructor(player: Player, private readonly _steps: readonly SequenceStep[], options: SequenceOptions) {
    const { repeat = 0, node = null } = options
    if (!(repeat >= 0))
      assertNumber(player, 'repeat', repeat, 0)
    super(player, node, options.onComplete)
    this._repeat = Math.floor(repeat)
  }

  public advance(delta: number): number {
    while (this.isPlaying) {
      const left = this._advanceCurrent(delta)
      if (left === PLAYING)
        return PLAYING
      if (!this.isPlaying)
        return left
      this._hasLasted ||= left < delta
      delta = left

      if (this._next === this._steps.length) {
        if (this._repeat === 0) {
          this.end('finished')
          return delta
        }
        if (!this._hasLasted) {
          // Steps that take no time are played once per frame. Otherwise, this would never return.
          this._hasLasted = true
          return PLAYING
        }
        this._hasLasted = false
        this._repeat--
        this._next = 0
      }
      this._startNext()
    }
    return this.isActive ? PLAYING : delta
  }

  public finish(): void {
    while (this.isActive) {
      for (const playback of this._current)
        playback.finish()
      if (this._stopIfBroken() || !this.isActive)
        return
      if (this._next === this._steps.length)
        this.end('finished')
      else
        this._startNext()
    }
  }

  public override stop(): void {
    if (this._isStarting) {
      this._isStopRequested = true
      return
    }
    // Marked first, so that a callback cannot start the next step.
    this.end('stopped')
    this._stopCurrent()
  }

  /** Returns the time left once all the tweens of the step are over, or `PLAYING`. */
  private _advanceCurrent(delta: number): number {
    let left = delta
    let isOver = true
    for (const playback of this._current) {
      if (!playback.isActive)
        continue
      const rest = playback.advance(delta)
      if (rest === PLAYING && playback.isActive)
        isOver = false
      else if (rest !== PLAYING)
        left = Math.min(left, rest)
    }
    if (!isOver)
      this._hasLasted ||= delta > 0
    if (!isOver && this.isActive)
      return PLAYING
    this._stopIfBroken()
    return left
  }

  /** A step that was stopped has not done its part: the next ones cannot count on it. */
  private _stopIfBroken(): boolean {
    const isBroken = this._current.some(({ state }) => state === 'stopped')
    if (isBroken)
      this.stop()
    return isBroken
  }

  private _startNext(): void {
    this._isStarting = true
    try {
      this._current = [this._steps[this._next++]() ?? []].flat() as Playback[]
    }
    finally {
      this._isStarting = false
    }
    for (const playback of this._current)
      playback.isInSequence = true

    if (!this.isActive) {
      this._stopCurrent()
    }
    else if (this._isStopRequested) {
      // The last step often destroys the node of the sequence: this is its end, and not an interruption.
      const isOver = this._next === this._steps.length && this._repeat === 0 && this._current.length === 0
      if (isOver)
        this.end('finished')
      else
        this.stop()
    }
  }

  private _stopCurrent(): void {
    for (const playback of this._current)
      playback.stop()
  }
}
