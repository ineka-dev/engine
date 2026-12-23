import type { NodeId, Point } from '@ineka/engine'
import type { Howl } from 'howler'
import type { HowlSound } from './howl'
import type { Mixer } from './Mixer'
import { NO_NODE } from '@ineka/engine'
import { Audio } from './Audio'

export interface FadeOptions {
  /** How long the volume takes to go up or down, in seconds. */
  fade?: number
}

export interface PlaySoundOptions extends FadeOptions {
  /** From 0 to 1. Defaults to 1. */
  volume?: number
  /** The speed, which also changes the pitch. Defaults to 1. */
  rate?: number
  loop?: boolean
  /** Whose volume it follows, see {@link setVolume}. Defaults to `effects`. */
  group?: string
  /** Where it comes from in the world. Without it, the sound is the same everywhere. */
  at?: Point | null
  /** How far from the listener it can be heard, when it has a position. Defaults to 1000. */
  range?: number
  /** Goes on when the engine is paused. */
  ignorePause?: boolean
}

/** A sound started by {@link playSound} or {@link playMusic}. Its values can be changed while it plays. */
export interface PlayingSound {
  /** From 0 to 1. */
  volume: number
  rate: number
  loop: boolean
  /** Where it comes from in the world, or null when the position does not matter. */
  at: Point | null
  range: number
  /** Whether it can be heard now: false while it is paused, and once it has ended. */
  readonly isPlaying: boolean
  /** Whether it has reached its end or was stopped. It cannot be played again. */
  readonly isEnded: boolean
  pause: () => void
  resume: () => void
  stop: (options?: FadeOptions) => void
}

/** What browsers accept. Out of this, howler or the browser fails. */
const MIN_RATE = 0.0625
const MAX_RATE = 16

/** Also turns NaN into the minimum. */
export function clamp(value: number, min: number, max: number): number {
  return value > min ? Math.min(value, max) : min
}

/** Nobody hears smaller differences: this saves calls while something moves slowly. */
function round(value: number): number {
  return Math.round(value * 1000) / 1000
}

/** One sound being played: what it should be, and what howler was last told. */
export class Voice implements PlayingSound {
  /** What the methods of the `Howl` need, to only change this sound. */
  public readonly id: number
  public volume: number
  public rate: number
  public loop: boolean
  public group: string
  public at: Point | null
  public range: number
  public ignorePause: boolean
  public isEnded: boolean = false
  public isFadingOut: boolean = false
  /** Set when the engine is paused while this sound plays. */
  public isPausedByEngine: boolean = false

  private _isPausedByCaller: boolean = false
  /**
   * Between a call to `Howl.play` and its `play` event, which is long when the file is not loaded or
   * when the browser waits for a click. Howler queues what it is told in the meantime, and not always
   * in a way that works: changes wait for the event.
   */
  private _isStarting: boolean = true
  private _fade: number
  /** Per second. */
  private _fadeSpeed: number = 0

  /** The values of the `Howl` itself, that ours are applied to. */
  private readonly _howlVolume: number
  private readonly _howlRate: number
  private readonly _howlLoop: boolean

  private _sentVolume: number = 1
  private _sentRate: number = 1
  private _sentLoop: boolean = false
  /** Null as long as howler does not have to pan this sound. */
  private _sentPan: number | null = null
  private _sentPaused: boolean = false

  constructor(
    private readonly _mixer: Mixer,
    public readonly howl: Howl,
    /** One that does not play yet, see {@link start}. */
    private readonly _sound: HowlSound,
    options: PlaySoundOptions,
    /** The node whose `Audio` trait gives the values, or `NO_NODE`. */
    public readonly nodeId: NodeId = NO_NODE,
  ) {
    this.volume = options.volume ?? 1
    this.rate = options.rate ?? 1
    this.loop = options.loop ?? false
    this.group = options.group ?? 'effects'
    this.at = options.at ?? null
    this.range = options.range ?? 1000
    this.ignorePause = options.ignorePause ?? false
    const { fade = 0 } = options
    this._fade = fade > 0 ? 0 : 1
    if (fade > 0)
      this._fadeSpeed = 1 / fade

    const id = this.id = _sound._id
    this._howlVolume = _sound._volume
    this._howlRate = _sound._rate
    this._howlLoop = _sound._loop

    this._readTrait()
    const heard = _mixer.hear(this)
    this._prepare(heard)
    if (heard)
      howl.stereo(this._sentPan = round(heard.pan), id)

    howl.on('play', this._onPlay, id)
    howl.on('end', this._onEnd, id)
    howl.on('stop', this._end, id)
    howl.on('playerror', this._end, id)
    // It has no sound ID: it is about the file.
    howl.on('loaderror', this._end)
  }

  /** Returns false when howler cannot play it. */
  public start(): boolean {
    if (this.howl.play(this.id) != null)
      return true
    this._isStarting = false
    this._end()
    return false
  }

  public get isPaused(): boolean {
    return this._isPausedByCaller || (this.isPausedByEngine && !this.ignorePause)
  }

  public get isPlaying(): boolean {
    return !this.isEnded && !this.isFadingOut && !this.isPaused
  }

  public pause(): void {
    this._isPausedByCaller = true
    this.sync()
  }

  public resume(): void {
    this._isPausedByCaller = false
    this.isPausedByEngine = false
    this.sync()
  }

  public stop({ fade = 0 }: FadeOptions = {}): void {
    if (this.isEnded)
      return
    // Nobody would hear the fade of a sound that is silent.
    if (fade > 0 && this._fade > 0 && !this._isStarting && !this.isPaused) {
      this.isFadingOut = true
      this._fadeSpeed = -this._fade / fade
      return
    }
    this.howl.stop(this.id)
    this._end()
  }

  /** @param elapsed The real time since the last update, in seconds. */
  public update(elapsed: number): void {
    this._readTrait()
    if (this._fadeSpeed !== 0 && !this._isStarting && !this.isPaused) {
      this._fade = clamp(this._fade + this._fadeSpeed * elapsed, 0, 1)
      if (this._fade === 0 && this.isFadingOut) {
        this.stop()
        return
      }
      if (this._fade === 1)
        this._fadeSpeed = 0
    }
    this.sync()
  }

  /** Tells howler what has changed. */
  public sync(): void {
    if (this.isEnded)
      return
    // Its owner has unloaded it, while it was playing.
    if (this.howl.state() === 'unloaded') {
      this._end()
      return
    }
    if (this._isStarting) {
      if (this._isWaiting)
        this._prepare(this._mixer.hear(this))
      return
    }

    if (this.isPaused !== this._sentPaused) {
      this._sentPaused = this.isPaused
      if (this.isPaused) {
        this.howl.pause(this.id)
      }
      else {
        this._isStarting = true
        this._prepare(this._mixer.hear(this))
        if (this.howl.play(this.id) == null)
          this._end()
        return
      }
    }
    this._send()
  }

  /** Whether howler will start it later: it waits for its file, or for a click. */
  private get _isWaiting(): boolean {
    // After an error, howler can already use it for something else, with another ID.
    return this._isStarting && this._sound._id === this.id && !this.howl.playing(this.id)
  }

  private _readTrait(): void {
    if (this.nodeId === NO_NODE)
      return
    const { data } = this._mixer.engine.get(Audio)
    this.volume = data.volume[this.nodeId]
    this.rate = data.rate[this.nodeId]
    this.loop = Boolean(data.loop[this.nodeId])
    this.group = data.group[this.nodeId]
    this.range = data.range[this.nodeId]
    this.ignorePause = Boolean(data.ignorePause[this.nodeId])
  }

  /**
   * Sets what a sound that does not play yet will start with. It is written and not told: howler would
   * put it in a queue that can wait until after the start.
   */
  private _prepare(heard: { volume: number } | null): void {
    // Howler starts it even when it was paused in the meantime: it is then paused as soon as it plays.
    this._sentVolume = this._sound._volume = this.isPaused ? 0 : this._getVolume(heard)
    this._sentRate = this._sound._rate = this._getRate()
    this._sentLoop = this._sound._loop = this._howlLoop || this.loop
  }

  private _send(): void {
    const { howl, id } = this
    const heard = this._mixer.hear(this)

    const loop = this._howlLoop || this.loop
    if (loop !== this._sentLoop)
      howl.loop(this._sentLoop = loop, id)

    // The first call makes howler restart the sound: for one with a position, it has to come at the start.
    const pan = heard ? round(heard.pan) : 0
    if (pan !== this._sentPan && (heard || this._sentPan !== null))
      howl.stereo(this._sentPan = pan, id)

    const rate = this._getRate()
    if (rate !== this._sentRate)
      howl.rate(this._sentRate = rate, id)

    const volume = this._getVolume(heard)
    if (volume !== this._sentVolume)
      howl.volume(this._sentVolume = volume, id)
  }

  private _getRate(): number {
    return clamp(this._howlRate * this.rate, MIN_RATE, MAX_RATE)
  }

  private _getVolume(heard: { volume: number } | null): number {
    const gain = this._mixer.getGain(this.group) * this._fade * (heard ? heard.volume : 1)
    return round(clamp(this._howlVolume * clamp(this.volume, 0, 1) * gain, 0, 1))
  }

  private readonly _onPlay = (): void => {
    const { howl, id } = this
    const isReallyPlaying = howl.playing(id)
    if (this.isEnded) {
      // It was stopped before it could start, and howler may have missed it.
      howl.off('play', this._onPlay, id)
      if (isReallyPlaying)
        howl.stop(id)
      return
    }
    // Howler also sends this event each time a sound loops.
    if (!this._isStarting)
      return
    this._isStarting = false
    // With HTML5 audio, it can have lost what it was told before the start.
    if (isReallyPlaying) {
      this._sentVolume = howl.volume(id) as number
      this._sentRate = howl.rate(id)
    }
    this.sync()
  }

  private readonly _onEnd = (): void => {
    // Howler also sends this event each time a sound loops.
    if (!this.howl.loop(this.id))
      this._end()
  }

  private readonly _end = (): void => {
    if (this.isEnded)
      return
    this.isEnded = true
    const { howl, id } = this
    if (!this._isStarting)
      howl.off('play', this._onPlay, id)
    // Howler may start it anyway, and `_onPlay` then stops it.
    else if (this._isWaiting)
      this._sound._volume = 0
    howl.off('end', this._onEnd, id)
    howl.off('stop', this._end, id)
    howl.off('playerror', this._end, id)
    howl.off('loaderror', this._end)
    this._mixer.forget(this)
  }
}
