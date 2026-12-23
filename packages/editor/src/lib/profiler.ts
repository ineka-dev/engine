import type { Engine, GraphicsTiming, System } from '@ineka/engine'
import type { FrameWatch, LongFrame, WorkReport } from '@ineka/test'
import { countWork, watchFrames } from '@ineka/test'

const HISTORY = 120
/** How often the work of the graphics card is counted, in milliseconds. It makes one frame a little slower. */
const COUNT_INTERVAL = 1000
const MAX_LONG_FRAMES = 3
/** For how long they are shown, in milliseconds. */
const LONG_FRAMES_AGE = 60_000

export interface SystemTiming {
  system: System
  /** The average time per frame, in milliseconds. */
  average: number
  /** The longest frame since the last sample. */
  peak: number
}

/** What the graphics card did, on average per frame, in milliseconds. */
export interface GraphicsSample {
  average: number
  passes: { name: string, average: number }[]
}

/** Measures frames, systems and the graphics card, from `start` to `stop`. */
export class Profiler {
  /** The duration of the last frames in milliseconds, oldest first. */
  public frames: number[] = []
  /** Undefined while nothing is known, and null when the browser does not tell. */
  public graphics: GraphicsSample | null | undefined

  /** What one of the last frames has drawn, or null when it is not known. */
  public work: WorkReport | null = null

  private _watch: FrameWatch | null = null
  private _counter: ReturnType<typeof countWork> = null
  private _countedAt = 0
  private _frameCount = 0
  private _totals = new Map<System, { total: number, current: number, peak: number }>()
  private _timings: SystemTiming[] = []
  private _last: number | null = null
  private _stops: (() => void)[] = []
  private _graphics = { count: 0, total: 0, passes: new Map<string, number>() }

  constructor(private readonly _engine: Engine) {}

  public start(): void {
    this.stop()
    this._last = null
    this.graphics = undefined
    this.work = null
    this._watch = watchFrames(this._engine)
    this._stops = [
      this._engine.measureSystems(this._onSystem),
      this._engine.measureGraphics(this._onGraphics, { passes: true }),
      this._engine.on('afterStep', this._onFrame),
    ]
  }

  public stop(): void {
    for (const stop of this._stops)
      stop()
    this._stops = []
    this._watch?.stop()
    this._counter?.stop()
    this._counter = null
  }

  /** The longest of the last frames, with what happened in them. */
  public getLongFrames(): LongFrame[] {
    return this._watch?.getLongest(MAX_LONG_FRAMES, performance.now() - LONG_FRAMES_AGE) ?? []
  }

  /** Called between two frames: counts what one of them draws, from time to time. */
  public countWork(now: number): void {
    if (this._counter) {
      const work = this._counter.stop()
      this._counter = null
      // The game can be stopped.
      if (work.frames > 0)
        this.work = work
    }
    else if (now - this._countedAt >= COUNT_INTERVAL) {
      this._countedAt = now
      this._counter = countWork(this._engine)
    }
  }

  public get fps(): number {
    if (this.frames.length === 0)
      return 0
    return 1000 * this.frames.length / this.frames.reduce((sum, frame) => sum + frame, 0)
  }

  /** The timings since the last call. It also updates `graphics`. */
  public sample(): SystemTiming[] {
    this._sampleGraphics()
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

  private _sampleGraphics(): void {
    const { count, total, passes } = this._graphics
    // The results come late when the card is slow: the previous ones stay in the meantime.
    if (count === 0)
      return
    this.graphics = { average: total / count, passes: Array.from(passes, ([name, time]) => ({ name, average: time / count })) }
    this._graphics = { count: 0, total: 0, passes: new Map() }
  }

  private _onSystem = (system: System, duration: number): void => {
    let entry = this._totals.get(system)
    if (!entry)
      this._totals.set(system, entry = { total: 0, current: 0, peak: 0 })
    entry.current += duration
  }

  private _onGraphics = (timing: GraphicsTiming | null): void => {
    if (!timing) {
      this.graphics = null
      return
    }
    const sum = this._graphics
    sum.count++
    sum.total += timing.total
    for (const [name, time] of timing.passes)
      sum.passes.set(name, (sum.passes.get(name) ?? 0) + time)
  }

  private _onFrame = (): void => {
    // Counting takes time in the system that draws.
    if (!this._counter)
      this._frameCount++
    for (const entry of this._totals.values()) {
      if (!this._counter) {
        entry.total += entry.current
        entry.peak = Math.max(entry.peak, entry.current)
      }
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
