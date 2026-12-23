import type { DrawTrace, Engine, GraphicsTiming, System } from '@ineka/engine'
import { getGl, onCall, onUpload } from './gl'
import { groupName } from './work'

/** A frame that was much longer than the ones around it. */
export interface LongFrame {
  /** From the end of the last frame to its own end, in milliseconds. */
  readonly duration: number
  /** When it ended, on the clock of `performance.now()`. */
  readonly time: number
  /** What happened in it, or an empty array when nothing that is known explains it. */
  readonly reasons: readonly string[]
}

interface Usual { current: number, average: number }

/** What was sent and made in one frame. */
interface Work {
  bytes: number
  largest: number
  largestFor: string
  shaders: string[]
}

interface LongRecord {
  readonly start: number
  /** When the engine began its own part. */
  readonly step: number
  readonly end: number
  /** The end of what came just after: a collection is known a bit later. */
  until: number
  readonly reasons: readonly string[]
  /** Whether most of it was not in the engine. */
  readonly isWait: boolean
}

/** What one frame has asked from the graphics card that can keep it busy during the next ones. */
interface Order {
  readonly start: number
  readonly end: number
  readonly reasons: readonly string[]
}

/** A frame that took the graphics card much longer than the others. */
interface HeavyFrame {
  /** When it was drawn. */
  readonly time: number
  readonly total: number
  readonly usual: number
}

/** A script of the page, as `PerformanceObserver` gives it. */
interface PageScript {
  readonly startTime: number
  readonly duration: number
  readonly invoker: string
  readonly sourceURL: string
  readonly sourceFunctionName: string
}

/** How many of the last frames say what is usual. */
const USUAL_FRAMES = 60
const UPDATE_FRAMES = 15
const MAX_RECORDS = 60
/** In milliseconds. Less than this is not worth telling. */
const LEAST = 3
/** Of the frame: what is shorter does not explain it. */
const LEAST_SHARE = 0.2
/** In bytes. */
const LARGE_UPLOAD = 256 * 1024
const MANY_NODES = 50
/** Above this share of the frames, the garbage collector explains none of them. */
const COMMON_SHARE = 0.3

/**
 * Looks at each frame, and keeps what happened in the long ones: a new shader, a large upload, a
 * slow system, the garbage collector. It costs a few microseconds per frame.
 *
 * @example
 * ```ts
 * const watch = watchFrames(engine)
 * // Later:
 * for (const { duration, reasons } of watch.getLongest(3))
 *   console.log(`${duration.toFixed(0)} ms: ${reasons.join(', ')}`)
 * watch.stop()
 * ```
 */
export function watchFrames(engine: Engine): FrameWatch {
  return new FrameWatch(engine)
}

export class FrameWatch {
  private readonly _records: LongRecord[] = []
  private readonly _orders: Order[] = []
  private readonly _heavyFrames: HeavyFrame[] = []
  private readonly _systems = new Map<System, Usual>()
  private readonly _intervals = new Float32Array(USUAL_FRAMES)
  private readonly _sorted = new Float32Array(USUAL_FRAMES)
  private _frames = 0
  /** The usual time between two frames, or 0 while it is not known. */
  private _usual = 0
  /** Of the part of the frame that is not in the engine: mostly waiting for the screen. */
  private readonly _wait: Usual = { current: 0, average: 0 }
  private readonly _card: Usual = { current: 0, average: 0 }
  private readonly _bytes: Usual = { current: 0, average: 0 }
  private readonly _nodes: Usual = { current: 0, average: 0 }

  private _start = 0
  private _end = 0
  private _work = createWork()
  private readonly _collections: number[] = []
  private _collectedFrames = 0
  private _isCollected = false
  private _hiddenAt = 0
  private _scripts: PageScript[] = []

  private _gl: WebGL2RenderingContext | null = null
  private _trace: DrawTrace | undefined
  private _stops: (() => void)[] = []

  constructor(private readonly _engine: Engine) {
    this._stops = [
      _engine.on('beforeStep', () => this._onStart()),
      _engine.on('afterStep', () => this._onEnd()),
      _engine.on('nodeCreated', () => this._nodes.current++),
      _engine.measureSystems((system, duration) => this._onSystem(system, duration)),
      _engine.measureGraphics(timing => this._onCard(timing)),
      this._watchCollector(),
      this._watchPage(),
    ]
  }

  public stop(): void {
    this._stops.forEach(stop => stop())
    this._trace?.stop()
    this._stops = []
  }

  /** How many times the garbage collector ran, at least. */
  public get collectionCount(): number { return this._collections.length }

  /** The longest frames that ended after a moment, the longest first. Only the ones that were unusual. */
  public getLongest(count: number, since: number = 0): LongFrame[] {
    return this._records
      .filter(({ end }) => end >= since)
      .sort((a, b) => (b.end - b.start) - (a.end - a.start))
      .slice(0, count)
      .map(record => ({ duration: record.end - record.start, time: record.end, reasons: this._explain(record) }))
  }

  private _onStart(): void {
    this._start = performance.now()
    const last = this._records.at(-1)
    if (last && last.until === Number.POSITIVE_INFINITY)
      last.until = this._start
    // The renderer can be installed after the tools.
    if (!this._gl)
      this._watchCard()
  }

  private _onSystem(system: System, duration: number): void {
    const entry = this._systems.get(system)
    if (entry)
      entry.current += duration
    else
      this._systems.set(system, { current: duration, average: -1 })
  }

  private _onEnd(): void {
    const now = performance.now()
    const interval = this._end === 0 ? 0 : now - this._end
    this._wait.current = this._end === 0 ? 0 : this._start - this._end
    if (interval > 0) {
      const isLong = this._usual > 0 && interval > this._usual * 1.5 + LEAST
      const order = this._describeWork()
      if (order.length > 0)
        push(this._orders, { start: this._end, end: now, reasons: order })
      if (isLong)
        this._keep(now, order)
      this._intervals[this._frames++ % USUAL_FRAMES] = interval
      if (this._frames % UPDATE_FRAMES === 0)
        this._usual = this._getMedian()
      if (this._isCollected)
        this._collectedFrames++
      if (!isLong)
        this._learn()
      for (const usual of this._systems.values())
        usual.current = 0
    }
    this._isCollected = false
    this._nodes.current = 0
    this._bytes.current = 0
    this._end = now
    this._work.bytes = this._work.largest = this._work.shaders.length = 0
  }

  /** A long frame does not say what is usual. When all of them get longer, they are not long anymore. */
  private _learn(): void {
    this._bytes.current = this._work.bytes
    learn(this._wait)
    learn(this._bytes)
    learn(this._nodes)
    for (const usual of this._systems.values())
      learn(usual)
  }

  private _describeWork(): string[] {
    const { bytes, largest, largestFor, shaders } = this._work
    const reasons: string[] = []
    if (shaders.length > 0)
      reasons.push(`${shaders.length} new shader${shaders.length > 1 ? 's' : ''}: ${listNames(shaders)}`)
    if (bytes > LARGE_UPLOAD && bytes > this._bytes.average * 3)
      reasons.push(`${formatSize(bytes)} sent to the graphics card${largest > bytes / 2 && largestFor ? `, mostly for ${largestFor}` : ''}`)
    return reasons
  }

  private _keep(end: number, order: readonly string[]): void {
    const reasons = [...order]
    if (this._nodes.current > MANY_NODES && this._nodes.current > this._nodes.average * 3)
      reasons.push(`${this._nodes.current} nodes created`)
    for (const [{ name }, { current, average }] of this._systems) {
      if (current > Math.max(average, 0) * 2 + LEAST && current > (end - this._end) * LEAST_SHARE)
        reasons.push(`system ${name}: ${format(current)} ms${average >= 0 ? `, usually ${format(average)}` : ''}`)
    }
    const isWait = this._wait.current > this._wait.average + this._usual / 2 + LEAST
    push(this._records, { start: this._end, step: this._start, end, until: Number.POSITIVE_INFINITY, reasons, isWait })
  }

  private _onCard(timing: GraphicsTiming | null): void {
    if (!timing)
      return
    const { total, time } = timing
    const usual = this._card.average
    const isHeavy = usual > 0 && total > usual * 1.5 + LEAST
    if (isHeavy)
      push(this._heavyFrames, { time, total, usual })
    this._card.current = total
    learn(this._card, isHeavy ? 0.02 : 0.1)
  }

  /** The card works after the script: a heavy frame can make a later one wait. */
  private _explainWait({ start }: LongRecord): string | null {
    let heavy: HeavyFrame | null = null
    for (const frame of this._heavyFrames) {
      if (frame.time < start && frame.time > start - Math.max(frame.total, this._usual) * 2 && frame.total > (heavy?.total ?? 0))
        heavy = frame
    }
    const isCause = heavy
      ? ({ start, end }: Order) => heavy.time >= start && heavy.time <= end
      : ({ end }: Order) => end <= start && end > start - this._usual * 2
    const cause = this._orders.findLast(isCause)?.reasons.join(', ')
    if (!heavy)
      return cause ? `just before: ${cause}` : null
    return `graphics card: ${format(heavy.total)} ms for a frame just before${cause ? ` (${cause})` : ''}, usually ${format(heavy.usual)}`
  }

  private _explain(record: LongRecord): string[] {
    const { start, step, end, until, reasons, isWait } = record
    const list = [...reasons]
    const wait = isWait && this._explainWait(record)
    if (wait)
      list.push(wait)
    const isUnusual = this._collectedFrames < this._frames * COMMON_SHARE
    if (isUnusual && this._collections.some(time => time > start && time <= until))
      list.push('the garbage collector ran, probably for a part of it')
    for (const script of this._scripts) {
      const { startTime, duration } = script
      // The one that runs the engine is known better by its systems.
      const isEngine = startTime <= step && startTime + duration > step
      if (startTime >= start && startTime < end && duration > LEAST && duration > (end - start) * LEAST_SHARE && !isEngine)
        list.push(describeScript(script))
    }
    if (this._hiddenAt > start && this._hiddenAt < end)
      list.push('the page was hidden')
    return list
  }

  private _watchCard(): void {
    const gl = this._gl = getGl(this._engine)
    if (!gl)
      return
    this._trace = this._engine.context.view?.traceDraws?.()
    const names = new WeakMap<object, string>()
    const programs = new WeakMap<object, string>()
    const getObject = (): string => this._trace ? groupName(this._trace.object) : ''
    this._stops.push(
      onUpload(gl, (bytes) => {
        const work = this._work
        work.bytes += bytes
        if (bytes > work.largest) {
          work.largest = bytes
          work.largestFor = bytes > LARGE_UPLOAD ? getObject() : ''
        }
      }),
      // Some renderers give a name to their shaders.
      onCall(gl, 'shaderSource', ([shader, source]) => names.set(shader, /#define SHADER_(?:NAME|TYPE) ([A-Z]\w*)/i.exec(source)?.[1] ?? '')),
      onCall(gl, 'attachShader', ([program, shader]) => programs.set(program, programs.get(program) || names.get(shader) || '')),
      onCall(gl, 'linkProgram', ([program]) => {
        const [name, object] = [programs.get(program), getObject()]
        this._work.shaders.push(`${name || 'unnamed'}${object && ` for ${object}`}`)
      }),
    )
  }

  /**
   * Chrome does not tell when it collects, and its size of the memory only changes from time to time.
   * But it says when an object is gone: this one goes with the next collection, even a short one.
   */
  private _watchCollector(): () => void {
    if (typeof FinalizationRegistry === 'undefined')
      return () => {}
    let isOn = true
    const registry = new FinalizationRegistry<number>(() => {
      if (!isOn)
        return
      if (this._collections.length === 1000)
        this._collections.splice(0, 500)
      this._collections.push(performance.now())
      this._isCollected = true
      registry.register({}, 0)
    })
    registry.register({}, 0)
    return () => {
      isOn = false
    }
  }

  private _watchPage(): () => void {
    if (typeof document === 'undefined' || !document.addEventListener)
      return () => {}
    const onHidden = (): void => {
      if (document.visibilityState === 'hidden')
        this._hiddenAt = performance.now()
    }
    document.addEventListener('visibilitychange', onHidden)
    let observer: PerformanceObserver | null = null
    if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) {
      observer = new PerformanceObserver((list) => {
        for (const { scripts } of list.getEntries() as unknown as { scripts: PageScript[] }[])
          this._scripts = [...this._scripts, ...scripts].slice(-MAX_RECORDS)
      })
      observer.observe({ type: 'long-animation-frame' })
    }
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      observer?.disconnect()
    }
  }

  private _getMedian(): number {
    const count = Math.min(this._frames, USUAL_FRAMES)
    const sorted = this._sorted.subarray(0, count)
    sorted.set(this._intervals.subarray(0, count))
    return sorted.sort()[count >> 1]
  }
}

function createWork(): Work {
  return { bytes: 0, largest: 0, largestFor: '', shaders: [] }
}

function learn(usual: Usual, share: number = 0.1): void {
  usual.average = usual.average <= 0 ? usual.current : usual.average + (usual.current - usual.average) * share
}

function push<T>(list: T[], item: T): void {
  if (list.length === MAX_RECORDS)
    list.shift()
  list.push(item)
}

function listNames(names: readonly string[]): string {
  const list = [...new Set(names)]
  return list.length > 3 ? `${list.slice(0, 3).join(', ')} and ${list.length - 3} more` : list.join(', ')
}

/** `another script of the page: 70 ms, loadLevel in /src/level.ts, from setTimeout`. */
function describeScript({ duration, invoker, sourceFunctionName: name, sourceURL }: PageScript): string {
  const file = sourceURL.replace(/^\w+:\/\/[^/]+|\?.*$/g, '')
  const from = invoker === 'FrameRequestCallback' ? 'requestAnimationFrame' : invoker.replace('TimerHandler:', '')
  return [`another script of the page: ${format(duration)} ms`, [name, file].filter(Boolean).join(' in '), from && `from ${from}`].filter(Boolean).join(', ')
}

function format(milliseconds: number): string {
  return String(milliseconds < 10 ? Math.round(milliseconds * 10) / 10 : Math.round(milliseconds))
}

function formatSize(bytes: number): string {
  return bytes < 1024 ** 2 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`
}
