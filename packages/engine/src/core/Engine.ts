import type { AssetSource } from '../types/assets'
import type { Command } from '../types/command'
import type { InputDevice } from '../types/input'
import type { NodeId } from '../types/node'
import type { EngineOptions } from '../types/options'
import type { DebugLayer, EngineView } from '../types/view'
import type { GraphicsListener, GraphicsProfiler, GraphicsProfilerOptions } from './GraphicsTimer'
import type { System, SystemFunction, SystemOptions, SystemPhase, SystemProfiler } from './System'
import type { TraitDataSchema, TraitDefinition } from './Trait'
import { EngineError } from '../errors/EngineError'
import { transformPlugin } from '../plugins/transform'
import { EventEmitter } from './EventEmitter'
import { Graph } from './Graph'
import { Interpolation } from './Interpolation'
import { Query } from './Query'
import { findOrderMistakes, sortSystems, SYSTEM_PHASES } from './System'
import { Time } from './Time'
import { TraitInstance } from './Trait'
import { WorldTransforms } from './WorldTransforms'

/**
 * A global interface for extending the Engine context.
 * Plugins can use TypeScript Module Augmentation to add strongly typed variables.
 *
 * @example
 * ```ts
 * declare module '@ineka/engine' {
 *   interface EngineContext {
 *     score: number
 *   }
 * }
 * ```
 */
export interface EngineContext {
  /** Set by the renderer plugin. */
  view?: EngineView
  /** Set by the assets plugin. */
  assets?: AssetSource
  [key: string]: unknown
}

/**
 * Events emitted by the Engine lifecycle.
 */
export interface EngineEvents {
  start: void
  beforeStep: void
  /** Emitted before the systems of each fixed step. */
  beforeFixedStep: void
  afterStep: void
  pause: void
  resume: void
  nodeCreated: NodeId
  /** Emitted for each destroyed node, children first, while its traits are still readable. */
  nodeDestroyed: NodeId
  nodeAttached: { parent: NodeId, child: NodeId }
  nodeDetached: { parent: NodeId, child: NodeId }
  /** A system or a hook has failed. The game keeps running. */
  error: EngineError
  destroy: void
}

/**
 * Interface for Engine Plugins.
 */
export interface Plugin {
  id: string
  /** The IDs of the plugins that must be installed before this one. */
  requires?: string[]
  /**
   * Called once by `engine.use`. The systems, event listeners and trait hooks added here are removed
   * with the plugin. Return a function to undo the rest: listeners on the page, context, timers.
   */
  install: (engine: Engine) => void | (() => void)
}

interface InstalledPlugin {
  plugin: Plugin
  /** What undoes the installation, in the order it was done. */
  cleanups: (() => void)[]
}

/**
 * The starting point of an Ineka game application.
 * Manages the main game loop, logic systems, and the data-oriented graph.
 *
 * @example
 * ```ts
 * const engine = new Engine({ container: '#game', framerate: 60 })
 * engine.use(pixiPlugin({ app }))
 * engine.run()
 * ```
 */
export class Engine extends EventEmitter<EngineEvents> {
  /**
   * Engine context for plugins to store shared data.
   * You can mutate this object directly to store global state.
   */
  public readonly context: EngineContext = {}
  public readonly graph: Graph
  public readonly rootNode: NodeId
  public readonly time: Time = new Time()
  /** The element that contains the game, or null outside of a browser. */
  public readonly container: HTMLElement | null

  /** The traits of each node as bitmasks, one array per chunk of 32 traits. */
  public signatures: Uint32Array[] = []

  /**
   * What tools can draw over the game, by name. A plugin adds the layers that show its own data:
   * nothing calls them unless `@ineka/editor` is open.
   */
  public readonly debugLayers: Map<string, DebugLayer> = new Map()

  /** What tools can run in the game, by name. The `addCommand` function of `@ineka/editor` adds them in development. */
  public readonly commands: Map<string, Command> = new Map()

  /** The input devices, by the ID of their plugin: `keyboard`, `gamepad`, `pointer`... */
  public readonly inputs: Map<string, InputDevice> = new Map()

  /**
   * Who measures the systems. A new array each time that it changes, like the next one.
   * @internal
   */
  public systemListeners: readonly { readonly profiler: SystemProfiler }[] = []
  /**
   * Who measures the graphics card, for the renderer.
   * @internal
   */
  public graphicsListeners: readonly GraphicsListener[] = []

  private _hooks: NonNullable<EngineOptions['hooks']>
  private _systems: Record<SystemPhase, readonly System[]> = { 'input': [], 'fixed-step': [], 'step': [], 'transform': [], 'render': [] }
  /** In the order they were added, which is not always the one they run in. */
  private _addedSystems: readonly System[] = []
  private _isOrderChecked = false
  private readonly _orderMistakes: Set<string> = new Set()
  private _plugins: Map<string, InstalledPlugin> = new Map()
  /** Where to record what has to be undone, while a plugin is being installed. */
  private _cleanups: (() => void)[] | null = null
  private readonly _worldTransforms: WorldTransforms = new WorldTransforms(this)
  private readonly _interpolation: Interpolation | null
  private _traits: Map<number, TraitInstance> = new Map()
  private _queries: Map<string, Query> = new Map()
  private _queriesByTrait: Map<number, Query[]> = new Map()

  /** Nodes whose traits changed during the current batch. A node can be there more than once. */
  private _changedNodes: NodeId[] = []
  private _batchDepth: number = 0

  private _frameId: number = 0
  private _phase: SystemPhase | null = null
  private _isRunning: boolean = false
  private _isPaused: boolean = false
  private _isDestroyed: boolean = false
  private _isStepRequested: boolean = false
  /** The last message logged for each system or hook, to log a repeating error only once. */
  private _loggedErrors: Map<unknown, string> = new Map()

  constructor(options: EngineOptions = {}) {
    super()
    this._hooks = options.hooks ?? {}
    this.container = findContainer(options.container ?? 'body')
    if (options.framerate != null)
      this.time.targetFramerate = options.framerate

    this.graph = new Graph(options.initialCapacity)
    this.graph.onResize = capacity => this._resize(capacity)
    this.graph.onCreateNode = (nodeId) => {
      try {
        this.emit('nodeCreated', nodeId)
      }
      catch (error) {
        // The caller never gets its ID, so nobody could destroy it.
        this.graph.destroyNode(nodeId)
        throw error
      }
    }
    this.graph.onDestroyNode = (nodeId) => {
      this.emit('nodeDestroyed', nodeId)
      for (const trait of this._traits.values())
        trait.removeNode(nodeId)
    }
    this.graph.onAddChild = (parent, child) => {
      // Its position is now relative to something else.
      this._interpolation?.snap(child)
      if (this.hasListeners('nodeAttached'))
        this.emit('nodeAttached', { parent, child })
    }
    this.graph.onRemoveChild = (parent, child) => {
      this._interpolation?.snap(child)
      if (this.hasListeners('nodeDetached'))
        this.emit('nodeDetached', { parent, child })
    }

    this.rootNode = this.graph.createNode()
    this.graph.root = this.rootNode
    this.use(transformPlugin())
    this._interpolation = options.interpolate === false ? null : new Interpolation(this)
    // Development tools are told about each game, which then needs no code for them.
    ;(globalThis as { __INEKA_DEVTOOLS__?: (engine: Engine) => void }).__INEKA_DEVTOOLS__?.(this)
  }

  /** Whether the loop is running. A paused engine is still running. */
  public get isRunning(): boolean { return this._isRunning }
  /** Whether the game logic is paused, see {@link pause}. */
  public get isPaused(): boolean { return this._isPaused }
  /** Whether `destroy` was called. A destroyed engine cannot be used again. */
  public get isDestroyed(): boolean { return this._isDestroyed }
  /** The phase being run, or null between phases. */
  public get phase(): SystemPhase | null { return this._phase }
  /** The instances of all the traits used so far. */
  public get traits(): Iterable<TraitInstance> { return this._traits.values() }
  /** All the systems, in the order they run. */
  public get systems(): readonly System[] { return SYSTEM_PHASES.flatMap(phase => this._systems[phase]) }

  /**
   * Installs a plugin into the engine.
   * Throws when a plugin that it requires is not installed yet.
   *
   * @example
   * ```ts
   * engine.use(howlerPlugin())
   * ```
   */
  public use(plugin: Plugin): this {
    if (this._plugins.has(plugin.id)) {
      console.warn(`Plugin ${plugin.id} is already installed.`)
      return this
    }
    const missing = plugin.requires?.filter(id => !this._plugins.has(id)) ?? []
    if (missing.length > 0)
      throw new EngineError(this, 'ENGINE:FAILURE', `Plugin ${plugin.id} needs ${missing.join(', ')}: install it first`)

    const cleanups: (() => void)[] = []
    const outer = this._cleanups
    this._plugins.set(plugin.id, { plugin, cleanups })
    this._cleanups = cleanups
    try {
      const cleanup = plugin.install(this)
      if (cleanup)
        cleanups.push(cleanup)
    }
    catch (error) {
      // Not half installed.
      this._cleanups = null
      this._undo(plugin.id)
      throw error
    }
    finally {
      this._cleanups = outer
    }
    return this
  }

  /** Whether a plugin is installed. */
  public hasPlugin(id: string): boolean {
    return this._plugins.has(id)
  }

  /**
   * Removes a plugin, with everything it has added. The nodes and their traits stay.
   * Throws when another plugin requires it.
   *
   * @example
   * ```ts
   * engine.uninstall('keyboard')
   * ```
   */
  public uninstall(id: string): void {
    const dependents = [...this._plugins.values()].filter(({ plugin }) => plugin.requires?.includes(id))
    if (dependents.length > 0)
      throw new EngineError(this, 'ENGINE:FAILURE', `Cannot remove plugin ${id}: ${dependents.map(({ plugin }) => plugin.id).join(', ')} needs it`)
    this._undo(id)
  }

  private _undo(id: string): void {
    const cleanups = this._plugins.get(id)?.cleanups ?? []
    this._plugins.delete(id)
    for (const cleanup of cleanups.toReversed()) {
      try {
        cleanup()
      }
      catch (error) {
        console.error(`Plugin ${id} was not removed properly:`, error)
      }
    }
  }

  /** @internal */
  public onUninstall(cleanup: () => void): void {
    this._cleanups?.push(cleanup)
  }

  public override on<K extends keyof EngineEvents>(event: K, listener: (payload: EngineEvents[K]) => void): () => void {
    const off = super.on(event, listener)
    this.onUninstall(off)
    return off
  }

  /**
   * Adds a system to a phase of the engine loop, see {@link SystemPhase}.
   * Within a phase, systems run in the order they were added, unless `before` or `after` says otherwise.
   *
   * @example
   * ```ts
   * engine.addSystem('fixed-step', movementSystem(), { name: 'movement' })
   * engine.addSystem('fixed-step', windSystem, { name: 'wind', before: 'movement' })
   * ```
   */
  public addSystem(phase: SystemPhase, system: SystemFunction, options: SystemOptions = {}): System {
    const entry: System = { name: options.name ?? (system.name || 'anonymous'), phase, run: system, enabled: true, before: [options.before ?? []].flat(), after: [options.after ?? []].flat() }
    const added = [...this._addedSystems, entry]
    const { sorted, cycle } = sortSystems(added.filter(other => other.phase === phase))
    if (cycle.length > 0)
      throw new EngineError(this, 'ENGINE:FAILURE', `Cannot add system ${entry.name}: nothing can run first among ${cycle.join(', ')}`)
    this._addedSystems = added
    this._systems[phase] = sorted
    this._isOrderChecked = false
    this.onUninstall(() => this.removeSystem(entry))
    return entry
  }

  /** Removes a system returned by `addSystem`. */
  public removeSystem(system: System): void {
    // Disabled too, in case the phase is running through the previous list.
    system.enabled = false
    this._addedSystems = this._addedSystems.filter(entry => entry !== system)
    this._systems[system.phase] = this._systems[system.phase].filter(entry => entry !== system)
  }

  /**
   * Calls a function with the duration of each system, each time that it runs. Several can listen at
   * once. Without any, nothing is measured.
   *
   * @example
   * ```ts
   * const stop = engine.measureSystems((system, milliseconds) => {
   *   if (milliseconds > 4)
   *     console.warn(`${system.name} took ${milliseconds.toFixed(1)} ms`)
   * })
   * ```
   *
   * @returns A function that stops it.
   */
  public measureSystems(profiler: SystemProfiler): () => void {
    const listener = { profiler }
    this.systemListeners = [...this.systemListeners, listener]
    const stop = (): void => {
      this.systemListeners = this.systemListeners.filter(other => other !== listener)
    }
    this.onUninstall(stop)
    return stop
  }

  /**
   * Calls a function with how long the graphics card worked on each frame, a few frames later. Several
   * can listen at once. Without any, nothing is measured.
   *
   * It gives the time of the whole frame, which costs so little that a released game can listen all
   * the time. Ask for the `passes` to know the time of each part too.
   *
   * @example
   * ```ts
   * const stop = engine.measureGraphics((timing) => {
   *   if (timing && timing.total > 12)
   *     console.warn(`The graphics card took ${timing.total.toFixed(1)} ms`)
   * })
   * ```
   *
   * @returns A function that stops it.
   */
  public measureGraphics(profiler: GraphicsProfiler, { passes = false }: GraphicsProfilerOptions = {}): () => void {
    const listener: GraphicsListener = { profiler, passes }
    this.graphicsListeners = [...this.graphicsListeners, listener]
    const stop = (): void => {
      this.graphicsListeners = this.graphicsListeners.filter(other => other !== listener)
    }
    this.onUninstall(stop)
    return stop
  }

  /**
   * Lazily gets or instantiates the memory arrays for a Trait Definition.
   * You usually don't need to call this unless you are writing low-level hot loops.
   *
   * @example
   * ```ts
   * const velocity = engine.get(Velocity)
   * ```
   */
  public get<T extends TraitDataSchema>(def: TraitDefinition<T>): TraitInstance<T> {
    let instance = this._traits.get(def.id)
    if (!instance) {
      while (this.signatures.length <= def.id >>> 5)
        this.signatures.push(new Uint32Array(this.graph.maxNodes))
      instance = new TraitInstance<any>(this, def)
      this._traits.set(def.id, instance)
      if (def.interpolate && this._interpolation) {
        // It stays when the plugin that uses the trait first is removed.
        const cleanups = this._cleanups
        this._cleanups = null
        this._interpolation.follow(instance)
        this._cleanups = cleanups
      }
    }
    return instance as TraitInstance<T>
  }

  /** Whether a node has a trait. Unlike `get`, it never allocates memory. */
  public has(nodeId: NodeId, def: TraitDefinition<any>): boolean {
    return this._traits.get(def.id)?.hasNode(nodeId) ?? false
  }

  /**
   * Gets the nodes that have all the given traits.
   * The result is cached and kept up to date: calling this every frame is cheap.
   *
   * @example
   * ```ts
   * const enemies = engine.query(Transform, Enemy)
   * for (let i = 0; i < enemies.activeNodeCount; i++) {
   *   const enemyId = enemies.activeNodes[i]
   *   // ...
   * }
   * ```
   */
  public query<T extends TraitDefinition<any>[]>(...defs: T): Query<T> {
    let key = ''
    for (let i = 0; i < defs.length; i++)
      key += `${defs[i].id}_`

    let query = this._queries.get(key)
    if (!query) {
      query = new Query(this, defs)
      this._queries.set(key, query)
      for (const id of new Set(defs.map(def => def.id)))
        this._queriesByTrait.set(id, [...(this._queriesByTrait.get(id) ?? []), query])
    }
    return query as Query<T>
  }

  /**
   * Computes world transforms now, from the local ones. The engine does it once per frame, in the
   * `transform` phase: call it in a `fixed-step` system that has to read where nodes have just moved.
   */
  public updateWorldTransforms(): void {
    this._worldTransforms.update()
  }

  /**
   * Shows a node where it is now, without a move from where it was. Call it after a teleport.
   *
   * @example
   * ```ts
   * transform.data.x[player] = checkpoint.x
   * engine.snap(player)
   * ```
   */
  public snap(nodeId: NodeId): void {
    this._interpolation?.snap(nodeId)
  }

  /** Whether nodes have changed since the current batch began, so that queries are out of date. */
  public get hasPendingChanges(): boolean {
    return this._changedNodes.length > 0
  }

  /**
   * Runs a function during which queries do not change, then updates them.
   * Systems already run this way. Use it to change nodes while looping over a query elsewhere,
   * for example in an event listener.
   */
  public batch(callback: () => void): void {
    this._batchDepth++
    this.graph.holdIds()
    try {
      callback()
    }
    finally {
      if (--this._batchDepth === 0)
        this._applyChanges()
    }
  }

  /** @internal */
  public notifyTraitAdded(nodeId: NodeId, traitId: number): void {
    this.signatures[traitId >>> 5][nodeId] |= 1 << (traitId & 31)
    this._notifyChange(nodeId, traitId)
  }

  /** @internal */
  public notifyTraitRemoved(nodeId: NodeId, traitId: number): void {
    this.signatures[traitId >>> 5][nodeId] &= ~(1 << (traitId & 31))
    this._notifyChange(nodeId, traitId)
  }

  /**
   * Starts the main engine loop.
   */
  public run(): void {
    if (this._isRunning)
      return
    if (this._isDestroyed)
      throw new EngineError(this, 'ENGINE:FAILURE', 'A destroyed engine cannot run again')
    this._isRunning = true
    this.time.reset()
    this.emit('start', undefined)
    this._frameId = requestAnimationFrame(this._onFrame)
  }

  /**
   * Stops the main engine loop. Nothing is drawn until `run` is called again:
   * use `pause` to keep the game on screen.
   */
  public stop(): void {
    if (!this._isRunning)
      return
    this._isRunning = false
    cancelAnimationFrame(this._frameId)
  }

  /**
   * Pauses the game logic: `fixed-step` and `step` systems stop,
   * while input, transforms and rendering go on.
   */
  public pause(): void {
    if (this._isPaused)
      return
    this._isPaused = true
    this.emit('pause', undefined)
  }

  /** Resumes the game logic after `pause`. */
  public resume(): void {
    if (!this._isPaused)
      return
    this._isPaused = false
    this._isStepRequested = false
    this.emit('resume', undefined)
  }

  /** Runs a single fixed step on the next frame of a paused game. */
  public stepOnce(): void {
    this._isStepRequested = this._isPaused
  }

  /**
   * Runs one frame. The loop calls it for you: it is public for tests and custom loops.
   * @param now The current time in milliseconds.
   */
  public step(now: number = performance.now()): void {
    this._checkOrder()
    this._runHook('beforeStep')
    this.emit('beforeStep', undefined)
    this.time.update(now, this._isPaused)

    this._runPhase('input', this.time.delta)
    if (!this._isPaused) {
      this.time.fixTimestep(() => this._runFixedStep())
      this._runPhase('step', this.time.delta)
    }
    else if (this._isStepRequested) {
      this._isStepRequested = false
      this._runFixedStep()
      this._runPhase('step', this.time.timestep)
    }
    this._runPhase('transform', this.time.delta)
    // A paused game shows its real state.
    if (!this._isPaused)
      this._interpolation?.apply(this.time.alpha)
    this._runPhase('render', this.time.delta)
    this._interpolation?.restore()

    this._runHook('afterStep')
    this.emit('afterStep', undefined)
  }

  /** Once the game runs, all its systems are there: a name that is still unknown is worth a word. */
  private _checkOrder(): void {
    if (this._isOrderChecked)
      return
    this._isOrderChecked = true
    for (const mistake of findOrderMistakes(this._addedSystems)) {
      if (!this._orderMistakes.has(mistake)) {
        this._orderMistakes.add(mistake)
        console.warn(mistake)
      }
    }
  }

  /**
   * Completely destroys the engine, freeing all memory and destroying all nodes.
   */
  public destroy(): void {
    if (this._isDestroyed)
      return
    this._isDestroyed = true
    this.stop()
    this.emit('destroy', undefined)

    this.graph.clear()
    for (const id of [...this._plugins.keys()].toReversed())
      this._undo(id)
    for (const system of this.systems)
      this.removeSystem(system)
    this._queries.clear()
    this._queriesByTrait.clear()
    this._traits.clear()
    this.systemListeners = []
    this.graphicsListeners = []
    this.clear()
  }

  private _onFrame = (now: number): void => {
    const frameId = this._frameId
    try {
      this.step(now)
    }
    finally {
      // Whatever went wrong in a listener, the game goes on.
      // The ID differs when the engine was stopped and started again during the frame.
      if (this._isRunning && this._frameId === frameId)
        this._frameId = requestAnimationFrame(this._onFrame)
    }
  }

  private _runFixedStep(): void {
    this._interpolation?.beforeStep()
    this.emit('beforeFixedStep', undefined)
    this._runPhase('fixed-step', this.time.timestep)
    this._interpolation?.afterStep()
  }

  private _runPhase(phase: SystemPhase, delta: number): void {
    const systems = this._systems[phase]
    this._phase = phase
    for (let i = 0; i < systems.length; i++) {
      if (systems[i].enabled)
        this._runSystem(systems[i], delta)
    }
    this._phase = null
  }

  private _runSystem(system: System, delta: number): void {
    const listeners = this.systemListeners
    const start = listeners.length > 0 ? performance.now() : 0

    this._batchDepth++
    this.graph.holdIds()
    try {
      system.run(this, delta)
    }
    catch (error) {
      this._reportError(system, 'SYSTEM:FAILURE', `Error in system ${system.name}`, error)
    }
    if (--this._batchDepth === 0)
      this._applyChanges()

    if (listeners.length > 0) {
      const duration = performance.now() - start
      for (let i = 0; i < listeners.length; i++)
        listeners[i].profiler(system, duration)
    }
  }

  private _runHook(name: 'beforeStep' | 'afterStep'): void {
    try {
      this._hooks[name]?.()
    }
    catch (error) {
      this._reportError(name, 'HOOK:FAILURE', `Error in ${name} hook`, error)
    }
  }

  private _reportError(source: unknown, code: 'SYSTEM:FAILURE' | 'HOOK:FAILURE', context: string, cause: unknown): void {
    const message = `${context}: ${cause instanceof Error ? cause.message : String(cause)}`
    // A system that fails usually fails every frame: say it once, not 60 times per second.
    if (this._loggedErrors.get(source) === message)
      return
    this._loggedErrors.set(source, message)

    const error = new EngineError(this, code, message, { cause })
    console.error(error)
    this.emit('error', error)
  }

  private _notifyChange(nodeId: NodeId, traitId: number): void {
    if (this._batchDepth > 0) {
      // Traits are usually added to one node after the other: this skips most duplicates.
      if (this._changedNodes[this._changedNodes.length - 1] !== nodeId)
        this._changedNodes.push(nodeId)
      return
    }
    const queries = this._queriesByTrait.get(traitId)
    if (queries) {
      for (let i = 0; i < queries.length; i++)
        queries[i].sync(nodeId)
    }
  }

  private _applyChanges(): void {
    if (this._changedNodes.length > 0) {
      for (const query of this._queries.values()) {
        for (let i = 0; i < this._changedNodes.length; i++)
          query.sync(this._changedNodes[i])
      }
      this._changedNodes.length = 0
    }
    this.graph.releaseIds()
  }

  private _resize(capacity: number): void {
    this.signatures = this.signatures.map((chunk) => {
      const resized = new Uint32Array(capacity)
      resized.set(chunk)
      return resized
    })
    for (const trait of this._traits.values())
      trait.resize(capacity)
    for (const query of this._queries.values())
      query.resize(capacity)
  }
}

function findContainer(selector: string): HTMLElement | null {
  if (typeof document === 'undefined')
    return null
  const container = document.querySelector<HTMLElement>(selector)
  if (!container)
    throw new EngineError(null, 'ENGINE:FAILURE', `No element matches the container selector "${selector}"`)
  return container
}
