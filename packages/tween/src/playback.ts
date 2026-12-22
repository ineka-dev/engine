import type { NodeId, TraitInstance } from '@ineka/engine'
import type { Player } from './player'
import { EngineError } from '@ineka/engine'

export type TweenState = 'playing' | 'paused' | 'finished' | 'stopped'

/** Controls something that plays: a tween, a wait or a sequence. */
export interface Tween {
  /** `finished` when it has reached its end, `stopped` when something has stopped it before. */
  readonly state: TweenState
  /**
   * Resolves when it is over: to `true` when it has reached its end, or to `false` when it was stopped,
   * by `stop`, by another tween, or because its node or the engine was destroyed. It never rejects.
   *
   * @example
   * ```ts
   * if (await tween(engine, door, Transform, { y: -50 }, { duration: 1 }).finished)
   *   openRoom()
   * ```
   */
  readonly finished: Promise<boolean>
  pause: () => void
  resume: () => void
  /** Stops where it is now. `onComplete` is not called. */
  stop: () => void
  /** Goes to the end right now, all repeats included, and calls `onComplete`. */
  finish: () => void
}

/** What `advance` returns while there is still something to play. */
export const PLAYING = -1

/** What tweens and sequences have in common. */
export abstract class Playback implements Tween {
  public state: TweenState = 'playing'
  /** The frame it was started in, or -1 when it was started between two frames. */
  public readonly frame: number
  /** A sequence plays it, and not the player. */
  public isInSequence: boolean = false
  /** The trait it cannot live without. */
  public readonly trait: TraitInstance | null = null

  private _finished: Promise<boolean> | null = null
  private _settle: ((isFinished: boolean) => void) | null = null

  constructor(protected readonly player: Player, public readonly nodeId: NodeId | null, private readonly _onComplete?: () => void) {
    this.frame = player.frame
    // When the node is already gone, this is as if it had been destroyed right after.
    if (player.isEngineDestroyed || (nodeId !== null && !player.engine.graph.isValid(nodeId)))
      this.state = 'stopped'
    else
      player.add(this)
  }

  public get isPlaying(): boolean { return this.state === 'playing' }
  public get isActive(): boolean { return this.state === 'playing' || this.state === 'paused' }

  public get finished(): Promise<boolean> {
    // Only made when it is asked for: most tweens do not need it.
    return this._finished ??= this.isActive
      ? new Promise((resolve) => { this._settle = resolve })
      : Promise.resolve(this.state === 'finished')
  }

  public pause(): void {
    if (this.state === 'playing')
      this.state = 'paused'
  }

  public resume(): void {
    if (this.state === 'paused')
      this.state = 'playing'
  }

  public stop(): void {
    this.end('stopped')
  }

  public abstract finish(): void

  /**
   * Plays some more time.
   * Returns the part of it that was left when the end was reached, or `PLAYING`.
   */
  public abstract advance(delta: number): number

  protected end(state: 'finished' | 'stopped'): void {
    if (!this.isActive)
      return
    this.state = state
    this.player.remove(this)
    this._settle?.(state === 'finished')
    if (state === 'finished')
      this._onComplete?.()
  }
}

/** @throws When a number would break the tween silently, frame after frame. */
export function assertNumber(player: Player, name: string, value: number, min: number = -Infinity): void {
  if (!Number.isFinite(value) || value < min)
    throw new EngineError(player.engine, 'ENGINE:FAILURE', `Cannot start a tween: ${name} must be a number${min === 0 ? ' that is not negative' : ''}, got ${value}`)
}
