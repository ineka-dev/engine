import type { Engine } from '@ineka/engine'

export interface AdaptiveScaleOptions {
  /**
   * The smallest scale, in both directions: 0.6 draws 36 % of the pixels.
   * @default 0.6
   */
  least?: number
  /**
   * How many frames per second the game should have. More than what the screen shows changes nothing.
   * @default 60
   */
  framerate?: number
}

/** The last change, until it is known whether it was a good one. */
interface Change {
  /** The scale before it. */
  readonly from: number
  readonly isLarger: boolean
  /** The time between two frames and the one of the graphics card, before it. */
  readonly interval: number
  readonly card: number | null
  /** How long a frame should take after it. */
  readonly expected: number
  /** How many windows have passed since. */
  age: number
}

/** Each scale has about 23 % fewer pixels than the one before it. */
const STEP = 0.88

// Parts of the time that a frame may take. The room between them stops the scale from going back and forth.
/** Longer than this between two frames is too slow. The clock of a screen is not exact. */
const SLOW = 1.08
/** Both halves of a window have to be late: a blast of half a second ends by itself. */
const SLOW_HALF = 1.03
/** The graphics card needs more than this when it is the one that is late. */
const BUSY = 0.78
/** With less than this part of the time between two frames, the card may not be what is late. */
const IDLE = 0.7
/** What the card may need after a change to a smaller scale, and to a larger one. */
const SMALLER_TO = 0.8
const LARGER_TO = 0.69

/** Frames are looked at in windows of at least this many milliseconds, and this many frames. */
const WINDOW = 700
const WINDOW_FRAMES = 12
/** Enough, however few frames there are. */
const LONG_WINDOW = 2000
/** After a change, for the results of the card that come late, and for its speed. */
const REST = 400
const REST_FRAMES = 10
/** At the start, a game loads and prepares its shaders. */
const FIRST_REST = 2000
/** Longer than this between two frames, the page was hidden or the browser did something else... */
const BREAK = 400
/** ...but not so many times in a row. */
const MOST_BREAKS = 3

// Numbers of windows in a row.
const SLOW_WINDOWS = 2
/** When the time of the card says that there is room. */
const SURE_WINDOWS = 5
/** When nothing says it: a larger scale is then only tried. */
const TRY_WINDOWS = 14
const MOST_WINDOWS = 220
/** After so many, a larger scale was right. */
const PROVEN_WINDOWS = 8

/** What the pixels do not change in the work of the card, before a change of scale tells. */
const FIXED_SHARE = 0.4
/** Below this part of what it measured when a scale was too large, the game has become lighter. */
const LIGHTER = 0.85

/**
 * Finds how large a picture the graphics card can draw in time, while the game runs. It goes down when
 * the card is late, and up again when there is room. When the systems of the game are what is slow, it
 * changes nothing: fewer pixels would not help.
 *
 * `threePlugin({ adaptive: true })` uses one for the canvas. Make one yourself to scale only a part of
 * your pipeline, such as the scene but not the texts over it.
 *
 * @example
 * ```ts
 * const resolution = new AdaptiveScale({ least: 0.5 })
 * const stop = resolution.watch(engine, scale => target.setSize(width * scale, height * scale))
 * ```
 */
export class AdaptiveScale {
  private readonly _scales: readonly number[]
  /** Milliseconds for a frame. */
  private readonly _aim: number
  private _scale = 1

  // The current window.
  private _time = 0
  private _count = 0
  private _longest = 0
  /** The first half of it, once it is over. */
  private _halfTime = 0
  private _halfCount = 0
  private _cardTime = 0
  private _cardCount = 0

  private _restTime = 0
  private _restFrames = 0
  private _breaks = 0
  private _slowWindows = 0
  private _goodWindows = 0
  private _patience = TRY_WINDOWS
  private _change: Change | null = null
  private _fixedShare = FIXED_SHARE
  /** A scale that was too large, and the work of the card just after it was left. */
  private _tooLarge: { readonly scale: number, load: number | null } | null = null
  /** The time between two frames that a smaller scale does not shorten: the one of the screen, or of the systems. */
  private _floor = 0
  /** How many windows it still counts. */
  private _floorLeft = 0
  private _floorPatience = MOST_WINDOWS

  constructor({ least = 0.6, framerate = 60 }: AdaptiveScaleOptions = {}) {
    if (!(least > 0 && least <= 1))
      throw new RangeError(`The smallest scale must be more than 0 and at most 1, got ${least}`)
    if (!(framerate > 0 && Number.isFinite(framerate)))
      throw new RangeError(`The framerate must be a positive number, got ${framerate}`)
    this._aim = 1000 / framerate
    const scales = [1]
    // The last step is not a tiny one.
    while (scales[scales.length - 1] * STEP > least * 1.03)
      scales.push(scales[scales.length - 1] * STEP)
    if (least < 1)
      scales.push(least)
    this._scales = scales
    this._rest(FIRST_REST)
  }

  /** What to multiply the width and the height of the picture with, from `least` to 1. */
  public get scale(): number { return this._scale }

  /** Goes back to the full size, and forgets what it knows. For another level, or another quality. */
  public reset(): void {
    this._scale = 1
    this._patience = TRY_WINDOWS
    this._change = this._tooLarge = null
    this._fixedShare = FIXED_SHARE
    this._floor = 0
    this._floorPatience = MOST_WINDOWS
    this._rest(FIRST_REST)
  }

  /**
   * Measures the frames of a game, from now on, and calls a function when there is another scale. It is
   * called between two frames. Resizing a canvas empties it: do that before the next drawing.
   *
   * @returns A function that stops it.
   */
  public watch(engine: Engine, onChange: (scale: number) => void): () => void {
    const stops = [
      engine.measureGraphics(timing => timing && this.addGraphicsTime(timing.total)),
      engine.on('afterStep', () => {
        // Not while a tool or a test moves the game by itself.
        if (engine.isRunning && engine.time.framerate > 0 && this.addFrame(1000 / engine.time.framerate))
          onChange(this._scale)
      }),
    ]
    return () => stops.forEach(stop => stop())
  }

  /** Tells how long the graphics card worked on a frame, in milliseconds. It works without, but knows less. */
  public addGraphicsTime(milliseconds: number): void {
    this._cardTime += milliseconds
    this._cardCount++
  }

  /**
   * Tells the time between two frames, in milliseconds.
   *
   * @returns Whether there is another `scale`.
   */
  public addFrame(milliseconds: number): boolean {
    if (milliseconds <= BREAK) {
      this._breaks = 0
    }
    else if (++this._breaks <= MOST_BREAKS) {
      this._rest()
      return false
    }
    if (this._restTime > 0 || this._restFrames > 0) {
      this._restTime -= milliseconds
      this._restFrames--
      this._cardTime = this._cardCount = 0
      return false
    }

    this._time += milliseconds
    this._count++
    this._longest = Math.max(this._longest, milliseconds)
    if (this._halfCount === 0 && this._time >= WINDOW / 2) {
      this._halfTime = this._time
      this._halfCount = this._count
    }
    if (this._time < WINDOW || (this._count < WINDOW_FRAMES && this._time < LONG_WINDOW))
      return false
    // One long frame is a new shader or the garbage collector, and says nothing about the others.
    const interval = this._count > 1 ? (this._time - this._longest) / (this._count - 1) : this._time
    const second = this._count > this._halfCount ? (this._time - this._halfTime) / (this._count - this._halfCount) : interval
    const better = Math.min(this._halfTime / this._halfCount, second)
    const card = this._cardCount > 0 ? this._cardTime / this._cardCount : null
    this._clear()
    return this._look(interval, better, card)
  }

  /** Decides, at the end of a window. */
  private _look(interval: number, betterHalf: number, card: number | null): boolean {
    if (interval < this._floor * 0.95) {
      this._floor = 0
      this._floorPatience = MOST_WINDOWS
    }
    else if (this._floor > 0 && --this._floorLeft <= 0) {
      this._floor = 0
    }
    let frame = Math.max(this._aim, this._floor)
    const isLate = interval > frame * SLOW && betterHalf > frame * SLOW_HALF
    // The card has time left: what is slow is elsewhere, and the card may take as long.
    const isElsewhere = isLate && card !== null && card <= frame * BUSY

    const change = this._change
    if (change && ++change.age === 1) {
      this._learn(change, card, frame)
      const hoped = change.interval - Math.max(frame, change.expected)
      if (!change.isLarger && isLate && (card === null || card < interval * IDLE) && change.interval - interval < hoped / 4) {
        // The smaller picture has changed nothing.
        this._setFloor(interval, this._floorPatience)
        this._floorPatience *= 2
        this._tooLarge = null
        this._resize(change.from)
        return true
      }
    }
    if (isElsewhere) {
      this._setFloor(interval)
      frame = interval
    }

    const load = card === null ? null : card / this._costOf(this._scale)
    if (this._tooLarge && load !== null)
      this._tooLarge.load ??= load

    if (isLate && !isElsewhere) {
      this._goodWindows = 0
      // It was only a try: no need to be sure.
      const isWrong = change !== null && change.isLarger && change.age <= PROVEN_WINDOWS
      if (++this._slowWindows < SLOW_WINDOWS && !isWrong)
        return false
      return isWrong ? this._goBack(change, card) : this._goSmaller(interval, card, frame)
    }
    this._slowWindows = 0
    this._goodWindows++
    if (change && change.age >= PROVEN_WINDOWS) {
      if (change.isLarger) {
        this._patience = TRY_WINDOWS
        if (this._tooLarge && this._scale >= this._tooLarge.scale)
          this._tooLarge = null
      }
      this._change = null
    }
    return this._goLarger(interval, card, load, frame)
  }

  private _goBack({ from }: Change, card: number | null): boolean {
    if (card === null)
      this._patience = Math.min(MOST_WINDOWS, this._patience * 2)
    else
      this._tooLarge = { scale: this._scale, load: null }
    this._resize(from)
    return true
  }

  private _goSmaller(interval: number, card: number | null, frame: number): boolean {
    const time = card ?? interval
    const scale = this._scales.find(scale => scale < this._scale && this._predict(time, scale) <= frame * SMALLER_TO) ?? this._scales[this._scales.length - 1]
    this._slowWindows = 0
    if (scale === this._scale)
      return false
    if (card !== null)
      this._tooLarge = { scale: this._scale, load: null }
    this._resize(scale, { from: this._scale, isLarger: false, interval, card, expected: this._predict(time, scale), age: 0 })
    return true
  }

  private _goLarger(interval: number, card: number | null, load: number | null, frame: number): boolean {
    const scale = this._scales.findLast(scale => scale > this._scale)
    if (scale === undefined)
      return false
    // A card with little to do slows down, and then says that it needs longer than it would: when it
    // has room, it has room. When it seems to have none, only a try can tell.
    let windows = card !== null && this._predict(card, scale) <= frame * LARGER_TO ? SURE_WINDOWS : this._patience
    if (this._tooLarge && load !== null && scale >= this._tooLarge.scale && load >= this._tooLarge.load! * LIGHTER)
      windows = MOST_WINDOWS
    if (this._goodWindows < windows)
      return false
    this._resize(scale, { from: this._scale, isLarger: true, interval, card, expected: this._predict(card ?? interval, scale), age: 0 })
    return true
  }

  /** How long the card would need with another scale. */
  private _predict(time: number, scale: number): number {
    return time * this._costOf(scale) / this._costOf(this._scale)
  }

  /** The work with a scale, as a part of the one at the full size. */
  private _costOf(scale: number): number {
    return this._fixedShare + (1 - this._fixedShare) * scale * scale
  }

  /** Two scales tell which part of the work comes from the pixels. */
  private _learn({ from, card: before }: Change, card: number | null, frame: number): void {
    // A card with little to do changes its speed.
    if (before === null || card === null || Math.min(before, card) < frame / 2)
      return
    const pixels = (before - card) / (from ** 2 - this._scale ** 2)
    const fixed = before - pixels * from ** 2
    const share = Math.min(0.9, Math.max(0.05, fixed / (fixed + pixels)))
    // The game has changed too in the meantime: only half of the way.
    this._fixedShare += (share - this._fixedShare) / 2
  }

  private _setFloor(interval: number, windows = MOST_WINDOWS): void {
    this._floor = interval
    this._floorLeft = windows
  }

  private _resize(scale: number, change: Change | null = null): void {
    this._scale = scale
    this._change = change
    this._rest()
  }

  private _rest(milliseconds = REST): void {
    this._clear()
    this._slowWindows = this._goodWindows = 0
    this._restTime = milliseconds
    this._restFrames = REST_FRAMES
  }

  private _clear(): void {
    this._time = this._count = this._longest = this._halfTime = this._halfCount = this._cardTime = this._cardCount = 0
  }
}
