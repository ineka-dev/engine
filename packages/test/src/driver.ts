import type { Engine, NodeId } from '@ineka/engine'
import type { GameSummary, ListOptions, NodeDescription, NodeList } from './describe'
import { findSimilarName } from '@ineka/engine'
import { findNode, findNodes, getName, parseAddress } from './address'
import { parseCondition, readCount } from './condition'
import { describeNode, findProblems, getContext, listNodes, summarize } from './describe'
import { getValue, round, setValue, toJson } from './values'

/** How long a scene can load, in milliseconds. */
const LOAD_TIMEOUT = 10_000
/** A game that is not paused does a fixed step long before this many frames, even in slow motion. */
const MAX_FRAMES = 1000
const MAX_SAMPLES = 12
const MAX_ERRORS = 50

export interface AdvanceOptions {
  /** How many fixed steps to run: 60 are a second of the game, unless its framerate was changed. */
  steps?: number
  /**
   * Stops as soon as it is true: a function, or a text such as `Player.Transform.x > 100`, `count(Brick) == 0`
   * or `scene == "Level"`. Several conditions are joined with `&&`.
   */
  until?: string | (() => boolean)
  /** The controls or the actions to hold in the meantime, such as `keyboard:ArrowRight` or `gameplay.move.right`. */
  hold?: readonly string[]
  /** The ones to press on the first step and release on the next one. */
  press?: readonly string[]
  /** The values to follow, such as `Player.Transform.y` or `count(Ball)`. */
  watch?: readonly string[]
  /** Stops after this many real seconds, for a game that has become too slow. */
  maxSeconds?: number
}

/** What a value did while the game advanced. */
export interface WatchedValue {
  from: unknown
  to: unknown
  min?: number
  max?: number
  /** Some of the values on the way, each after the step it was read at. Only the ones that differ from the one before. */
  samples: [step: number, value: unknown][]
}

export interface AdvanceReport {
  steps: number
  /** Set when it stopped before the end because of `maxSeconds`. */
  isTooSlow?: boolean
  /** Whether `until` became true. */
  reached?: boolean
  watched?: Record<string, WatchedValue>
  /** How many nodes of each name were created and destroyed. */
  created?: Record<string, number>
  destroyed?: Record<string, number>
  /** When it has changed. */
  scene?: { from: string | null, to: string | null }
  /** The systems that failed. */
  errors?: string[]
}

export interface DriverOptions {
  /** Whether a system that fails makes `step` and `advance` fail too, instead of only being in `errors`. */
  throwErrors?: boolean
}

/**
 * Plays a game from code: it moves its time by exact steps, holds its controls, and reads and changes its nodes.
 *
 * The first step takes the game off the clock. {@link release} gives it back.
 *
 * @example
 * ```ts
 * const game = drive(engine)
 * await game.advance({ steps: 30, hold: ['keyboard:ArrowRight'] })
 * console.log(game.get('Player.Transform.x'))
 * ```
 */
export class GameDriver {
  /** What went wrong in the systems, the last ones. */
  public readonly errors: string[] = []
  /** How many fixed steps were run. */
  public steps: number = 0

  private _now = 0
  private _isHeld = false
  /** Whether the loop was running when the game was held. */
  private _wasRunning = false
  private readonly _simulated = new Set<string>()
  private readonly _cleanups: (() => void)[]
  private _lastError: Error | null = null

  constructor(public readonly engine: Engine, private readonly _options: DriverOptions = {}) {
    this._cleanups = [
      engine.on('beforeFixedStep', () => {
        this.steps++
      }),
      engine.on('error', (error) => {
        this._lastError = error
        this.errors.push(error.message)
        if (this.errors.length > MAX_ERRORS)
          this.errors.shift()
      }),
    ]
  }

  // Time

  /** Whether the game only advances when it is told to. */
  public get isHeld(): boolean {
    return this._isHeld && !this.engine.isRunning
  }

  /** Takes the game off the clock. It stays on screen as it is. */
  public hold(): void {
    if (this.isHeld)
      return
    this._wasRunning ||= this.engine.isRunning
    this.engine.stop()
    this._isHeld = true
    // The next frame starts from here, without the time since the last one.
    this.engine.time.reset()
    this.engine.time.update(this._now, true)
  }

  /** Releases the controls and lets the game follow the clock again. */
  public release(): void {
    this.releaseAll()
    if (this._isHeld && this._wasRunning && !this.engine.isDestroyed)
      this.engine.run()
    this._isHeld = false
    this._wasRunning = false
  }

  /**
   * Runs fixed steps at once, each in its own frame. While the game is paused, it only runs the frames.
   * Promises do not go on in between: use {@link advance} when a scene can change.
   */
  public step(count: number = 1): this {
    this.hold()
    for (let i = 0; i < count; i++)
      this._runStep()
    return this
  }

  /**
   * Runs the game until it has done a number of steps, or until a condition is true.
   * It waits for the scenes that load, and returns what has happened.
   *
   * With `until`, `steps` is how long to try: 600 by default. It does not fail when the condition stays false:
   * read `reached`, or use {@link until}.
   *
   * @example
   * ```ts
   * const { reached, destroyed } = await game.advance({ until: 'count(Brick) < 10', watch: ['Ball.Transform.y'] })
   * ```
   */
  public async advance({ steps, until, hold = [], press = [], watch = [], maxSeconds = Number.POSITIVE_INFINITY }: AdvanceOptions = {}): Promise<AdvanceReport> {
    const count = steps ?? (until ? 600 : 1)
    if (!(count >= 0 && Number.isFinite(count)))
      throw new RangeError(`The number of steps must be positive, got ${count}`)
    this.hold()
    await this._load()

    const { engine } = this
    const isReached = typeof until === 'string' ? parseCondition(engine, until) : until
    const watched = watch.map(address => ({ address, values: [readWatched(engine, address)] }))
    const scene = getContext(engine).scenes?.current ?? null
    const changes = this._recordChanges()
    const errorCount = this.errors.length
    const held = [...hold, ...press]
    const end = performance.now() + maxSeconds * 1000
    let done = 0
    let reached = isReached?.() ?? false

    try {
      held.forEach(control => this.press(control))
      while (done < count && !reached && performance.now() < end) {
        this._runStep()
        done++
        if (done === 1)
          press.forEach(control => this.releaseControl(control))
        changes.nameCreated()
        await nextTask()
        await this._load()
        for (const { address, values } of watched)
          values.push(this._peek(address))
        reached = isReached?.() ?? false
      }
    }
    finally {
      held.forEach(control => this.releaseControl(control))
      changes.stop()
    }

    const report: AdvanceReport = { steps: done }
    if (done < count && !reached)
      report.isTooSlow = true
    if (until)
      report.reached = reached
    if (watched.length > 0)
      report.watched = Object.fromEntries(watched.map(({ address, values }) => [address, summarizeValues(values)]))
    if (changes.created.size > 0)
      report.created = Object.fromEntries(changes.created)
    if (changes.destroyed.size > 0)
      report.destroyed = Object.fromEntries(changes.destroyed)
    const newScene = getContext(engine).scenes?.current ?? null
    if (newScene !== scene)
      report.scene = { from: scene, to: newScene }
    if (this.errors.length > errorCount)
      report.errors = this.errors.slice(errorCount)
    return report
  }

  /**
   * Same as {@link advance}, and fails when the condition does not become true in time.
   *
   * @example
   * ```ts
   * await game.until('Player.Player.isGrounded')
   * ```
   */
  public async until(condition: string | (() => boolean), options: Omit<AdvanceOptions, 'until'> = {}): Promise<AdvanceReport> {
    const report = await this.advance({ ...options, until: condition })
    if (!report.reached) {
      const text = typeof condition === 'string' ? `"${condition}"` : 'The condition'
      const watched = report.watched ? `. ${Object.entries(report.watched).map(([address, { from, to }]) => `${address} went from ${JSON.stringify(from)} to ${JSON.stringify(to)}`).join(', ')}` : ''
      throw new Error(`${text} was still false after ${report.steps} steps${watched}`)
    }
    return report
  }

  // Input

  /**
   * Holds a control, until {@link releaseControl}: `keyboard:Space`, `gamepad:A`, `pointer:LEFT`,
   * or an action of the game: `gameplay.jump`, `gameplay.move.left`.
   * @param control The control or the action.
   * @param value How far it is pushed, for a trigger or an axis.
   */
  public press(control: string, value: number = 1): this {
    this._simulate(control, value)
    return this
  }

  public releaseControl(control: string): this {
    this._simulate(control, 0)
    return this
  }

  public releaseAll(): this {
    for (const control of [...this._simulated])
      this.releaseControl(control)
    return this
  }

  /** Moves the pointer, in the coordinates of the view. */
  public movePointer(x: number, y: number): this {
    const pointer = this.engine.inputs.get('pointer')
    if (!pointer?.simulate)
      throw new Error('The game has no pointer: install pointerPlugin from @ineka/pointer')
    pointer.simulate('X', x)
    pointer.simulate('Y', y)
    return this
  }

  // Nodes

  /** The only node with this name or this trait. Fails when there is none, or several. */
  public find(address: string): NodeId {
    return findNode(this.engine, parseAddress(address))
  }

  public findAll(address: string): NodeId[] {
    return findNodes(this.engine, parseAddress(address))
  }

  public count(address: string): number {
    return this.findAll(address).length
  }

  /** The value at an address, such as `Player.Transform.x`. */
  public get<T = any>(address: string): T {
    return getValue(this.engine, address) as T
  }

  /** Changes the value at an address, to put the game in the state to try. */
  public set(address: string, value: unknown): this {
    setValue(this.engine, address, value)
    return this
  }

  /** A node with all its values, as JSON. */
  public describe(address: string): NodeDescription {
    return describeNode(this.engine, this.find(address))
  }

  public list(options?: ListOptions): NodeList {
    return listNodes(this.engine, options)
  }

  // Game

  /** The state of the whole game, as short JSON. */
  public summarize(): GameSummary {
    return summarize(this.engine, this.isHeld)
  }

  /** The mistakes that make no noise, such as a trait without its plugin. */
  public findProblems(): string[] {
    return findProblems(this.engine)
  }

  /** Runs a command of the game, added with `addCommand`. */
  public async run(name: string, ...args: unknown[]): Promise<unknown> {
    const { commands } = this.engine
    const command = commands.get(name)
    if (!command) {
      const meant = findSimilarName(name, commands.keys())
      throw new Error(`The game has no command ${name}${meant ? `: did you mean ${meant}?` : ''} It has ${[...commands.keys()].join(', ') || 'none'}`)
    }
    return command.run(...args)
  }

  /** Starts the current scene again. */
  public async restart(): Promise<void> {
    const { scenes } = getContext(this.engine)
    if (!scenes?.current)
      throw new Error('There is no scene to restart: the game has to use switchScene from @ineka/scene')
    await scenes.restart()
  }

  /** Lets go of the game, which goes on by itself if it did before. */
  public dispose(): void {
    if (!this.engine.isDestroyed)
      this.release()
    for (const cleanup of this._cleanups)
      cleanup()
  }

  private _runStep(): void {
    const { engine } = this
    if (engine.isDestroyed)
      throw new Error('The game was destroyed')
    this.hold()
    this._lastError = null
    const before = this.steps
    for (let frame = 0; frame < MAX_FRAMES && this.steps === before; frame++) {
      // One step a frame, whatever the speed of the game.
      this._now += Math.min(1 / (engine.time.scale || 1), 10) * engine.time.timestep * 1000
      engine.step(this._now)
      if (engine.isPaused)
        break
    }
    if (this._options.throwErrors && this._lastError)
      throw this._lastError
  }

  /** Waits for the scene that loads. The game does not advance in the meantime. */
  private async _load(): Promise<void> {
    const { scenes } = getContext(this.engine)
    const start = performance.now()
    while (scenes?.pending) {
      if (performance.now() - start > LOAD_TIMEOUT)
        throw new Error(`The scene ${scenes.pending} is still loading after ${LOAD_TIMEOUT / 1000} seconds`)
      await nextTask()
    }
  }

  private _simulate(name: string, value: number): void {
    const [id, control] = this._findControl(name)
    const device = this.engine.inputs.get(id)
    if (!device?.simulate) {
      const devices = [...this.engine.inputs].filter(([, other]) => other.simulate).map(([other]) => other)
      throw new Error(`The game has no ${id} to use ${name}. It has ${devices.join(', ') || 'no input plugin'}`)
    }
    device.simulate(control, value)
    if (value)
      this._simulated.add(name)
    else
      this._simulated.delete(name)
  }

  private _findControl(name: string): [device: string, control: string] {
    if (name.includes(':'))
      return [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)]

    const actions = getContext(this.engine).actions?.describe() ?? []
    const choices = new Map<string, readonly string[]>()
    for (const { name: action, bindings } of actions) {
      if (Array.isArray(bindings))
        choices.set(action, bindings)
      else
        Object.entries(bindings).forEach(([direction, controls]) => choices.set(`${action}.${direction}`, controls ?? []))
    }
    const controls = choices.get(name)
    if (!controls) {
      const meant = findSimilarName(name, choices.keys())
      throw new Error(`${name} is not a control or an action${meant ? `: did you mean ${meant}?` : ''} Write a control as keyboard:Space${choices.size > 0 ? `, or one of ${[...choices.keys()].join(', ')}` : ''}`)
    }
    const usable = controls.find(control => this.engine.inputs.get(control.split(':')[0])?.simulate)
    if (!usable)
      throw new Error(`No device of the game has a control for ${name}: ${controls.join(', ') || 'it has none'}`)
    return this._findControl(usable)
  }

  /** A value that can be gone, with the node that has it. */
  private _peek(address: string): unknown {
    try {
      return readWatched(this.engine, address)
    }
    catch {
      return null
    }
  }

  private _recordChanges(): { created: Map<string, number>, destroyed: Map<string, number>, nameCreated: () => void, stop: () => void } {
    const { engine } = this
    const created = new Map<string, number>()
    const destroyed = new Map<string, number>()
    let isNew = new Set<NodeId>()
    const add = (counts: Map<string, number>, id: NodeId): void => {
      const name = getName(engine, id) || '(no name)'
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    // A node has no name yet when it is created.
    const nameCreated = (): void => {
      isNew.forEach(id => add(created, id))
      isNew = new Set()
    }
    const cleanups = [
      engine.on('nodeCreated', (id) => {
        isNew.add(id)
      }),
      engine.on('nodeDestroyed', (id) => {
        if (isNew.delete(id))
          add(created, id)
        add(destroyed, id)
      }),
    ]
    return {
      created,
      destroyed,
      nameCreated,
      stop: () => {
        nameCreated()
        cleanups.forEach(cleanup => cleanup())
      },
    }
  }
}

/** Plays a game that already runs, see {@link GameDriver}. */
export function drive(engine: Engine, options?: DriverOptions): GameDriver {
  return new GameDriver(engine, options)
}

function readWatched(engine: Engine, address: string): unknown {
  return readCount(engine, address)?.() ?? getValue(engine, address)
}

function summarizeValues(values: readonly unknown[]): WatchedValue {
  const numbers = values.filter(value => typeof value === 'number')
  const last = values.length - 1
  const every = Math.max(1, Math.ceil(last / MAX_SAMPLES))
  const samples: [number, unknown][] = []
  // Only when it has changed.
  let previous = JSON.stringify(toJson(values[0]))
  for (let step = 0; step <= last; step = step < last ? Math.min(last, step + every) : last + 1) {
    const value = toJson(values[step])
    const text = JSON.stringify(value)
    if (text !== previous) {
      previous = text
      samples.push([step, value])
    }
  }
  return {
    from: toJson(values[0]),
    to: toJson(values[last]),
    ...numbers.length > 0 && {
      min: round(numbers.reduce((a, b) => Math.min(a, b))),
      max: round(numbers.reduce((a, b) => Math.max(a, b))),
    },
    samples,
  }
}

const { setImmediate: setImmediateOfNode } = globalThis as { setImmediate?: (callback: () => void) => void }

/** Lets promises and events go on. Browsers slow timers down in a tab that is not visible, but not messages. */
function nextTask(): Promise<void> {
  if (setImmediateOfNode)
    return new Promise(resolve => setImmediateOfNode(resolve))
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })
}
