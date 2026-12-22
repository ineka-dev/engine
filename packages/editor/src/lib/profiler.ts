import type { Engine, System } from '@ineka/engine'

const HISTORY = 120

export interface SystemTiming {
  system: System
  /** The average time per frame, in milliseconds. */
  average: number
  /** The longest frame since the last sample. */
  peak: number
}

/** Measures frames and systems, from `start` to `stop`. */
export class Profiler {
  /** The duration of the last frames in milliseconds, oldest first. */
  public frames: number[] = []

  private _frameCount = 0
  private _totals = new Map<System, { total: number, current: number, peak: number }>()
  private _timings: SystemTiming[] = []
  private _last: number | null = null

  constructor(private readonly _engine: Engine) {}

  public start(): void {
    this._last = null
    this._engine.profiler = (system, duration) => {
      let entry = this._totals.get(system)
      if (!entry)
        this._totals.set(system, entry = { total: 0, current: 0, peak: 0 })
      entry.current += duration
    }
    this._engine.on('afterStep', this._onFrame)
  }

  public stop(): void {
    this._engine.profiler = null
    this._engine.off('afterStep', this._onFrame)
  }

  public get fps(): number {
    if (this.frames.length === 0)
      return 0
    return 1000 * this.frames.length / this.frames.reduce((sum, frame) => sum + frame, 0)
  }

  /** The timings since the last call. */
  public sample(): SystemTiming[] {
    if (this._frameCount === 0)
      return this._timings
    this._timings = this._engine.systems.map((system) => {
      const { total = 0, peak = 0 } = this._totals.get(system) ?? {}
      return { system, average: total / this._frameCount, peak }
    })
    this._totals.clear()
    this._frameCount = 0
    return this._timings
  }

  private _onFrame = (): void => {
    this._frameCount++
    for (const entry of this._totals.values()) {
      entry.total += entry.current
      entry.peak = Math.max(entry.peak, entry.current)
      entry.current = 0
    }

    const now = performance.now()
    if (this._last !== null) {
      this.frames.push(now - this._last)
      if (this.frames.length > HISTORY)
        this.frames.shift()
    }
    this._last = now
  }
}
