import type { Engine } from './Engine'

/** How long the graphics card worked on one frame, in milliseconds. */
export interface GraphicsTiming {
  readonly total: number
  /** When the frame was drawn, on the clock of `performance.now()`. */
  readonly time: number
  /**
   * The parts that the game has named, in the order they were drawn. The rest is only in the total.
   * It is empty when nobody has asked for the passes.
   */
  readonly passes: ReadonlyMap<string, number>
}

/** Receives how long the graphics card took for a frame, or null when the browser does not tell. */
export type GraphicsProfiler = (timing: GraphicsTiming | null) => void

export interface GraphicsProfilerOptions {
  /**
   * Measures each part that the game has named too. The browser then has to stop and start its clock
   * for each one.
   * @default false
   */
  passes?: boolean
}

/** @internal */
export interface GraphicsListener {
  readonly profiler: GraphicsProfiler
  readonly passes: boolean
}

interface TimerExtension {
  readonly TIME_ELAPSED_EXT: number
  readonly GPU_DISJOINT_EXT: number
}

/** What was drawn between two moments of a frame. The name is empty outside of the passes. */
interface Part {
  readonly name: string
  readonly query: WebGLQuery
}

interface Frame {
  readonly parts: Part[]
  readonly time: number
  /** Who was listening when it was drawn: the others did not ask for it, or not for its passes. */
  readonly listeners: readonly GraphicsListener[]
}

/** Results come a few frames later. With more than this, the card is so late that measuring would only add to it. */
const MAX_WAITING_FRAMES = 10

/**
 * Measures how long the graphics card works, for a renderer that draws with WebGL 2.
 * It does nothing until somebody calls `engine.measureGraphics`.
 */
export class GraphicsTimer {
  /** Undefined until it is needed, and null when the browser does not have it. */
  private _extension: TimerExtension | null | undefined
  private _gl: WebGL2RenderingContext | null = null
  private readonly _free: WebGLQuery[] = []
  /** The frames whose results are not there yet, oldest first. */
  private readonly _waiting: Frame[] = []
  /** The parts of the frame that is being drawn, or null when it is not measured. */
  private _parts: Part[] | null = null
  private _hasPasses = false
  private _pass = ''

  constructor(
    private readonly _engine: Engine,
    /** Gives the context, or something else when the renderer does not use WebGL. */
    private readonly _getContext: () => unknown,
  ) {}

  /** The pass that is being drawn, also when nobody measures. It is empty outside of the passes. */
  public get pass(): string { return this._pass }

  /** Draws a whole frame. */
  public measureFrame(draw: () => void): void {
    const listeners = this._engine.graphicsListeners
    if (listeners.length === 0) {
      this.dispose()
      draw()
      return
    }
    if (this._gl?.isContextLost())
      this._forget()
    if (this._extension === undefined)
      this._connect()
    if (!this._extension) {
      for (const { profiler } of listeners)
        profiler(null)
      draw()
      return
    }

    this._collect()
    if (this._waiting.length >= MAX_WAITING_FRAMES) {
      draw()
      return
    }
    const parts: Part[] = this._parts = []
    const time = performance.now()
    this._hasPasses = listeners.some(({ passes }) => passes)
    this._begin()
    try {
      draw()
    }
    finally {
      this._gl!.endQuery(this._extension.TIME_ELAPSED_EXT)
      this._waiting.push({ parts, time, listeners })
      this._parts = null
    }
  }

  /** Draws a part of a frame, to know how long it takes. A pass can hold others: each one only counts its own work. */
  public measurePass(name: string, draw: () => void): void {
    const outer = this._pass
    this._enter(name)
    try {
      draw()
    }
    finally {
      this._enter(outer)
    }
  }

  /** Frees what it has on the graphics card. */
  public dispose(): void {
    if (this._free.length === 0 && this._waiting.length === 0)
      return
    for (const query of this._free)
      this._gl!.deleteQuery(query)
    for (const { query } of this._waiting.flatMap(({ parts }) => parts))
      this._gl!.deleteQuery(query)
    this._free.length = this._waiting.length = 0
  }

  private _connect(): void {
    const gl = this._getContext() as Partial<WebGL2RenderingContext> | null | undefined
    this._gl = typeof gl?.createQuery === 'function' ? gl as WebGL2RenderingContext : null
    this._extension = this._gl?.getExtension('EXT_disjoint_timer_query_webgl2') ?? null
  }

  /** The browser has thrown everything away, the extension too. */
  private _forget(): void {
    this._free.length = this._waiting.length = 0
    this._extension = undefined
  }

  private _begin(): void {
    const query = this._free.pop() ?? this._gl!.createQuery()!
    this._parts!.push({ name: this._pass, query })
    this._gl!.beginQuery(this._extension!.TIME_ELAPSED_EXT, query)
  }

  private _enter(pass: string): void {
    this._pass = pass
    if (!this._parts || !this._hasPasses)
      return
    // The browser only measures one thing at a time.
    this._gl!.endQuery(this._extension!.TIME_ELAPSED_EXT)
    this._begin()
  }

  private _collect(): void {
    const gl = this._gl!
    // The last part is ready after the others.
    const isReady = (frame: Frame | undefined): boolean => frame !== undefined
      && Boolean(gl.getQueryParameter(frame.parts[frame.parts.length - 1].query, gl.QUERY_RESULT_AVAILABLE))

    // The card has done something else in the meantime, or has changed its speed: the numbers mean nothing.
    if (isReady(this._waiting[0]) && gl.getParameter(this._extension!.GPU_DISJOINT_EXT)) {
      this._free.push(...this._waiting.flatMap(({ parts }) => parts.map(({ query }) => query)))
      this._waiting.length = 0
    }
    while (isReady(this._waiting[0])) {
      const { parts, time, listeners } = this._waiting.shift()!
      let total = 0
      const passes = new Map<string, number>()
      for (const { name, query } of parts) {
        const duration = gl.getQueryParameter(query, gl.QUERY_RESULT) as number / 1e6
        total += duration
        if (name)
          passes.set(name, (passes.get(name) ?? 0) + duration)
        this._free.push(query)
      }
      for (const listener of listeners) {
        // One can have stopped since.
        if (this._engine.graphicsListeners.includes(listener))
          listener.profiler({ total, time, passes })
      }
    }
  }
}
