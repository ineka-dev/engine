import type { DebugLayer, Engine, NodeId } from '@ineka/engine'
import type { LongFrame, WorkReport } from '@ineka/test'
import type { InjectionKey, Ref, ShallowRef } from 'vue'
import type { Chat } from './lib/chat'
import type { Command } from './lib/commands'
import type { Scope } from './lib/complete'
import type { Desk } from './lib/floating'
import type { LogStore } from './lib/logs'
import type { GraphicsSample, SystemTiming } from './lib/profiler'
import type { SceneNode } from './lib/scene'
import type { FloatingId, Settings, WindowId } from './lib/settings'
import type { EditorContext, EditorOptions } from './options'
import * as Ineka from '@ineka/engine'
import { getAddress } from '@ineka/test'
import { computed, inject, ref, shallowRef, watch } from 'vue'
import { createChat } from './lib/chat'
import { getUsage, needsArguments } from './lib/commands'
import { evaluate } from './lib/evaluate'
import { createDesk } from './lib/floating'
import { Profiler } from './lib/profiler'
import { buildScene, getNodeName } from './lib/scene'
import { useSettings } from './lib/settings'

/** How often the panels read the game again, in milliseconds. Drawing at 60 Hz would slow it down. */
const REFRESH_INTERVAL = 100
/** How long the nodes selected before a reload are waited for, in milliseconds. */
const RESTORE_DELAY = 10_000
/** How many selected nodes are remembered. */
const MAX_SAVED_NODES = 200
/** How many lines of the console are remembered. */
const MAX_HISTORY = 50

const STRUCTURE_EVENTS = ['nodeCreated', 'nodeDestroyed', 'nodeAttached', 'nodeDetached'] as const

/** What the panels share: the game, what is selected, and a regular sample of the engine. */
export interface Session {
  engine: Engine
  logs: LogStore
  settings: Settings
  /** Where the windows are. */
  desk: Desk
  resetLayout: () => void
  resetSettings: () => void
  /** Changes when the panels should read the engine again. */
  tick: Readonly<Ref<number>>
  isPaused: Readonly<Ref<boolean>>
  fps: Readonly<Ref<number>>
  frames: Readonly<ShallowRef<number[]>>
  timings: Readonly<ShallowRef<SystemTiming[]>>
  /** Undefined when the renderer does not measure it, and null when the browser does not tell. */
  graphics: Readonly<ShallowRef<GraphicsSample | null | undefined>>
  /** What one of the last frames has drawn, or null when it is not known. */
  work: Readonly<ShallowRef<WorkReport | null>>
  longFrames: Readonly<ShallowRef<LongFrame[]>>
  scene: Readonly<ShallowRef<SceneNode[]>>
  filter: Ref<string>
  /** The window over the other ones. */
  front: Ref<FloatingId | null>
  /** The selected nodes, in the order they were selected. */
  selection: Readonly<Ref<readonly NodeId[]>>
  /** The last selected node, or `NO_NODE`. */
  selected: Readonly<Ref<NodeId>>
  /** What the pointer is over, in the scene list or in the game: each shows it for the other. */
  hovered: ShallowRef<readonly NodeId[]>
  /** The debug layers that can be shown, by name. */
  layers: Readonly<Ref<Record<string, DebugLayer>>>
  /** Those of the editor, which need the colors of its page. */
  ownLayers: ShallowRef<Record<string, DebugLayer>>
  /** Selects nodes in place of the current ones, and shows their properties. */
  select: (ids: readonly NodeId[]) => void
  /** Reads the engine now, after a change made by the editor. */
  refresh: () => void
  /** Runs a change and logs what went wrong, instead of breaking the editor. */
  attempt: (change: () => void) => void
  /** The commands of the console and of the palette, by name. */
  getCommands: () => Map<string, Command>
  /** What the console can reach. */
  getScope: () => Scope
  /** Runs what is typed in the console. */
  runCode: (code: string) => void
  /** Runs a command chosen in the palette, or starts to write it in the console when it needs arguments. */
  launch: (command: Command) => void
  /** What the console starts with, until it takes it. */
  draft: Ref<string>
  /** Whether the console was already open when the page was loaded: the keyboard then stays with the game. */
  isConsoleRestored: boolean
  isPaletteOpen: Ref<boolean>
  chat: Chat
  /** Opens a window, and the editor if needed. */
  reveal: (id: WindowId) => void
  /** How fast the game runs. */
  speed: Readonly<Ref<number>>
  setSpeed: (speed: number) => void
  togglePause: () => void
  setLayer: (name: string, isShown: boolean) => void
  /** Calls a function on each frame while the editor is open, until the returned one is called. */
  onFrame: (callback: () => void) => () => void
  dispose: () => void
}

export const SESSION: InjectionKey<Session> = Symbol('session')

export function useSession(): Session {
  return inject(SESSION)!
}

/** The traits of the game, whichever package they come from, for the console. */
function getTraitsByName(engine: Engine): Record<string, unknown> {
  return Object.fromEntries(Array.from(engine.traits, ({ def }) => [def.name, def]))
}

export function createSession(engine: Engine, options: EditorOptions, logs: LogStore): Session {
  const store = useSettings(options.open ?? false, document.title || location.pathname)
  const { settings } = store
  const desk = createDesk(settings)
  const profiler = new Profiler(engine)
  const tick = ref(0)
  const isPaused = ref(engine.isPaused)
  const fps = ref(0)
  const frames = shallowRef<number[]>([])
  const timings = shallowRef<SystemTiming[]>([])
  const graphics = shallowRef<GraphicsSample | null>()
  const work = shallowRef<WorkReport | null>(null)
  const longFrames = shallowRef<LongFrame[]>([])
  const scene = shallowRef<SceneNode[]>([])
  const filter = ref('')
  const front = ref<FloatingId | null>(null)
  const selectedRefs = shallowRef<Ineka.NodeRef[]>([])
  const hovered = shallowRef<readonly NodeId[]>([])
  const pluginLayers = shallowRef<ReadonlyMap<string, DebugLayer>>(new Map())
  const ownLayers = shallowRef<Record<string, DebugLayer>>({})
  const layers = computed<Record<string, DebugLayer>>(() => ({ ...Object.fromEntries(pluginLayers.value), ...ownLayers.value, ...options.layers }))
  const speed = ref(engine.time.scale)
  const draft = ref('')
  const isPaletteOpen = ref(false)
  const frameCallbacks = new Set<() => void>()

  const selection = computed<readonly NodeId[]>((previous) => {
    void tick.value
    const ids = selectedRefs.value.map(node => engine.graph.resolveRef(node)).filter(id => id !== Ineka.NO_NODE)
    // The same array when nothing has changed, or the panels would render on each tick.
    return previous?.length === ids.length && ids.every((id, index) => id === previous[index]) ? previous : ids
  })
  const selected = computed(() => selection.value.at(-1) ?? Ineka.NO_NODE)

  const reveal = (id: WindowId): void => {
    settings.windows[id] = true
    settings.isOpen = true
  }

  const getCommands = (): Map<string, Command> => {
    const commands = new Map<string, Command>()
    const add = (command: Command): unknown => commands.set(command.name, command)
    for (const [name, run] of Object.entries(options.commands ?? {})) {
      if (typeof run === 'function')
        add({ name, run: run as Command['run'] })
    }
    engine.commands.forEach(add)

    // Of the console itself, unless the game has its own ones with the same names.
    const list = (): string => Array.from(commands.values(), command => [getUsage(command), command.description].filter(Boolean).join('  ')).join('\n')
    const builtIns: Command[] = [
      { name: 'help', description: 'List the commands', group: 'Editor', run: list },
      // Once the result of the command is written.
      { name: 'clear', description: 'Clear the console', group: 'Editor', run: () => queueMicrotask(() => logs.clear()) },
    ]
    builtIns.filter(({ name }) => !commands.has(name)).forEach(add)
    return commands
  }

  const chat = createChat(engine, () => ({ engine, logs: logs.entries.value, selection: selection.value, commands: getCommands() }), () => reveal('chat'), settings.isOpen && settings.windows.chat)
  chat.connect()

  const context: EditorContext = {
    // Not from `selection`, which is not updated while the editor is closed.
    selection: () => selectedRefs.value.map(node => engine.graph.resolveRef(node)).filter(id => id !== Ineka.NO_NODE).map(id => getAddress(engine, id)),
  }
  engine.context.editor = context

  // The game as it was left. A closed editor never changes it.
  if (settings.isOpen && settings.speed > 0) {
    engine.time.scale = settings.speed
  }
  else if (!settings.isOpen) {
    settings.speed = 0
    settings.systemsOff = []
  }
  if (settings.systemsOff.length > 0)
    logs.add('warn', [`Still turned off in the editor since your last visit: ${settings.systemsOff.join(', ')}`])

  const seenSystems = new WeakSet<Ineka.System>()
  /** Systems come and go with scenes: the new ones are turned off as the previous ones were. */
  const turnSystemsOff = (): void => {
    if (settings.systemsOff.length === 0)
      return
    for (const system of engine.systems) {
      if (!seenSystems.has(system) && settings.systemsOff.includes(system.name))
        system.enabled = false
      seenSystems.add(system)
    }
  }

  /** The nodes that were selected before the page was loaded again. */
  let toSelect = settings.selection
  const restoreUntil = performance.now() + RESTORE_DELAY
  const restoreSelection = (): void => {
    if (toSelect.length === 0)
      return
    const isReady = toSelect.every(({ id, name }) => engine.graph.isValid(id) && getNodeName(engine, id) === name)
    if (isReady)
      selectedRefs.value = toSelect.map(({ id }) => engine.graph.getRef(id))
    // The game may load for a while, or have changed.
    if (isReady || performance.now() > restoreUntil)
      toSelect = []
  }

  /** Plugins come and go while the editor is open. They add a few layers at most: comparing them on each frame costs nothing. */
  const updateLayers = (): void => {
    const [known, { debugLayers }] = [pluginLayers.value, engine]
    if (known.size !== debugLayers.size || Array.from(debugLayers).some(([name, layer]) => known.get(name) !== layer))
      pluginLayers.value = new Map(debugLayers)
  }

  let isSceneOutdated = true
  const invalidateScene = (): void => {
    isSceneOutdated = true
  }

  let isDisposed = false
  const sample = (): void => {
    // The command that has removed the editor asks for it once it is done.
    if (isDisposed)
      return
    turnSystemsOff()
    restoreSelection()
    chat.connect()
    isPaused.value = engine.isPaused
    speed.value = engine.time.scale
    fps.value = Math.round(profiler.fps)
    frames.value = [...profiler.frames]
    timings.value = profiler.sample()
    graphics.value = profiler.graphics
    work.value = profiler.work
    if (settings.windows.performance)
      longFrames.value = profiler.getLongFrames()
    if (isSceneOutdated) {
      isSceneOutdated = false
      scene.value = buildScene(engine, filter.value)
    }
    tick.value++
  }

  const refresh = (): void => {
    invalidateScene()
    sample()
  }

  let frameId = 0
  let lastRefresh = 0
  const onFrame = (now: number): void => {
    frameId = requestAnimationFrame(onFrame)
    if (settings.windows.performance)
      profiler.countWork(now)
    if (now - lastRefresh >= REFRESH_INTERVAL) {
      lastRefresh = now
      sample()
    }
    // Before they are drawn: the layer of a plugin that is gone would fail.
    updateLayers()
    for (const callback of frameCallbacks)
      callback()
  }

  // The game must draw first, or the debug layer would be one frame late.
  // Callbacks run in the order they were requested, so ask again when the game starts after us.
  const requestAfterGame = (): void => queueMicrotask(() => {
    cancelAnimationFrame(frameId)
    if (settings.isOpen && !isDisposed)
      frameId = requestAnimationFrame(onFrame)
  })

  // A closed editor measures nothing and listens to nothing.
  const start = (): void => {
    desk.start()
    profiler.start()
    engine.on('start', requestAfterGame)
    for (const event of STRUCTURE_EVENTS)
      engine.on(event, invalidateScene)
    updateLayers()
    refresh()
    frameId = requestAnimationFrame(onFrame)
  }
  const stop = (): void => {
    desk.stop()
    cancelAnimationFrame(frameId)
    profiler.stop()
    engine.off('start', requestAfterGame)
    for (const event of STRUCTURE_EVENTS)
      engine.off(event, invalidateScene)
  }

  const watchers = [
    watch(() => settings.isOpen, isOpen => isOpen ? start() : stop(), { flush: 'sync' }),
    watch(filter, refresh),
  ]
  if (settings.isOpen)
    start()

  /** Whether the pause comes from the editor, and not from the game. */
  let isPausedHere = false
  /** Undoes what the editor has changed in how the game runs. */
  const releaseGame = (): void => {
    if (settings.speed > 0)
      engine.time.scale = 1
    for (const system of engine.systems) {
      if (settings.systemsOff.includes(system.name))
        system.enabled = true
    }
  }

  let lastResult: unknown

  const getScope = (): Scope => {
    const commands = getCommands()
    const traits = new Map<unknown, Ineka.TraitInstance>(Array.from(engine.traits, instance => [instance.def, instance]))
    return {
      values: {
        ...Ineka,
        ...getTraitsByName(engine),
        ...options.commands,
        ...Object.fromEntries(Array.from(commands.values(), ({ name, run }) => [name, run])),
        engine,
        node: selected.value,
        nodes: selection.value,
        $_: lastResult,
      },
      commands,
      isTrait: value => typeof value === 'function' && 'schema' in value,
      call: (owner, method, argument) => owner === engine && method === 'get' ? traits.get(argument) : undefined,
    }
  }

  /** Runs code and gives what it returns to a function, once it is there. */
  const run = (code: string, onResult: (value: unknown) => void, onError?: () => void): void => {
    logs.add('input', [code])
    settings.history = [...settings.history.filter(other => other !== code), code].slice(-MAX_HISTORY)
    const fail = (error: unknown): void => {
      logs.add('error', [error])
      onError?.()
    }
    const finish = (value: unknown): void => {
      lastResult = value
      logs.add('output', [value === undefined ? 'undefined' : value])
      onResult(value)
    }
    try {
      const { values, commands } = getScope()
      const command = commands.get(code.trim())
      if (command && needsArguments(command)) {
        logs.add('output', [`Usage: ${getUsage(command)}`])
      }
      else {
        // The name of a command is enough to run it.
        const value = evaluate(command ? `${command.name}()` : code, values)
        if (value instanceof Promise)
          value.then(finish, fail)
        else
          finish(value)
      }
    }
    catch (error) {
      fail(error)
    }
    refresh()
  }

  return {
    engine,
    logs,
    settings,
    desk,
    resetLayout: store.resetLayout,
    resetSettings() {
      releaseGame()
      store.reset()
      refresh()
    },
    tick,
    isPaused,
    fps,
    frames,
    timings,
    graphics,
    work,
    longFrames,
    scene,
    filter,
    front,
    selection,
    selected,
    hovered,
    layers,
    ownLayers,
    select: (ids) => {
      selectedRefs.value = ids.map(id => engine.graph.getRef(id))
      settings.selection = ids.slice(0, MAX_SAVED_NODES).map(id => ({ id, name: getNodeName(engine, id) }))
      toSelect = []
      if (ids.length > 0)
        settings.windows.scene = true
    },
    refresh,
    attempt(change) {
      try {
        change()
      }
      catch (error) {
        logs.add('error', [error])
        settings.windows.console = true
      }
      refresh()
    },
    getCommands,
    getScope,
    runCode: code => run(code, () => {}),
    launch(command) {
      if (needsArguments(command)) {
        draft.value = `${command.name}(`
        reveal('console')
        return
      }
      // Without the console, a result or an error would go unseen.
      const show = (): void => reveal('console')
      run(`${command.name}()`, value => value !== undefined && show(), show)
    },
    draft,
    isConsoleRestored: settings.isOpen && settings.windows.console,
    isPaletteOpen,
    chat,
    reveal,
    speed,
    setSpeed(value) {
      engine.time.scale = value
      settings.speed = value
      speed.value = value
    },
    togglePause() {
      if (engine.isPaused) {
        engine.resume()
      }
      else {
        engine.pause()
        isPausedHere = true
        const off = engine.on('resume', () => {
          isPausedHere = false
          off()
        })
      }
      refresh()
    },
    setLayer(name, isShown) {
      settings.layers = settings.layers.filter(other => other !== name)
      if (isShown)
        settings.layers.push(name)
    },
    onFrame(callback) {
      frameCallbacks.add(callback)
      return () => frameCallbacks.delete(callback)
    },
    dispose() {
      isDisposed = true
      watchers.forEach(unwatch => unwatch())
      if (settings.isOpen)
        stop()
      // The game goes on without the editor. The settings stay, for the next time.
      if (!engine.isDestroyed) {
        releaseGame()
        if (isPausedHere)
          engine.resume()
      }
      chat.dispose()
      if (engine.context.editor === context)
        delete engine.context.editor
      store.dispose()
    },
  }
}
