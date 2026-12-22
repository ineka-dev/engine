/** The longest frame the game can see, in seconds. */
const MAX_DELTA = 0.25

export class Time {
  /**
   * How fast the game runs: `0.5` is slow motion, `2` is twice as fast.
   */
  public scale: number = 1

  /** Time of the last frame in milliseconds, or null when the next frame is the first one. */
  private _last: number | null = null
  private _delta: number = 0
  private _accumulator: number = 0
  private _targetFramerate: number = 60
  private _fps: number = 0

  /**
   * Get engine's delta time in seconds.
   * This is the time passed since the last frame, scaled, and never more than 0.25 seconds:
   * the game does not jump forward after a pause or in a tab that was in the background.
   * Use this in `step` systems.
   *
   * @example
   * ```ts
   * transform.data.x[id] += velocity.data.x[id] * engine.time.delta
   * ```
   */
  public get delta(): number { return this._delta }

  /**
   * Get the current engine's time for a fixed step in seconds.
   * Use this in `fixed-step` systems for deterministic updates (like physics).
   *
   * @example
   * ```ts
   * velocity.data.y[id] += gravity * engine.time.timestep
   * ```
   */
  public get timestep(): number { return 1 / this._targetFramerate }

  /**
   * How far the current frame is between two fixed steps, from 0 to 1.
   * Use it to draw objects moved by `fixed-step` systems smoothly on fast displays.
   */
  public get alpha(): number { return Math.min(this._accumulator / this.timestep, 1) }

  /** Get the current actual framerate in frames per second. */
  public get framerate(): number { return this._fps }

  /** Get the number of fixed steps per second. */
  public get targetFramerate(): number { return this._targetFramerate }

  /** Set the number of fixed steps per second. */
  public set targetFramerate(value: number) {
    if (!(value > 0 && Number.isFinite(value)))
      throw new RangeError(`The framerate must be a positive number, got ${value}`)
    this._targetFramerate = value
  }

  /**
   * Starts a new frame, used by the engine's step loop.
   * @param now The current time in milliseconds.
   * @param isPaused Whether the game time stands still.
   */
  public update(now: number, isPaused: boolean = false): void {
    // An animation frame can be dated slightly before the call that asked for it.
    const elapsed = this._last === null ? 0 : Math.max(0, now - this._last) / 1000
    this._last = now
    this._fps = elapsed > 0 ? 1 / elapsed : 0
    this._delta = isPaused ? 0 : Math.min(elapsed, MAX_DELTA) * this.scale
    this._accumulator += this._delta
  }

  /** Forgets the last frame, so that the time until the next one does not count. */
  public reset(): void {
    this._last = null
  }

  /**
   * Calls a function once for each fixed step that fits in the time accumulated so far.
   * Used in engine's `step` method to make fixed steps.
   */
  public fixTimestep(callback: () => void): void {
    // The tolerance absorbs rounding: 60 frames of 1/60 s must give 60 steps.
    while (this._accumulator >= this.timestep - 1e-9) {
      this._accumulator = Math.max(0, this._accumulator - this.timestep)
      callback()
    }
  }
}
