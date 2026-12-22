import type { Engine, NodeRef } from '@ineka/engine'
import { EngineError, getNodeRef } from '@ineka/engine'

/** A part of the game that is shown on its own: a menu, a level, a game over screen. */
export interface Scene<Data = any, Loaded = any> {
  /** Shown in errors. */
  readonly name: string
  /** Gets what the scene needs before it starts. The previous scene goes on in the meantime. */
  readonly load?: (engine: Engine, data: Data) => Promise<Loaded> | Loaded
  /**
   * Creates the scene. Systems, `engine.on` listeners and trait hooks added here are removed when the scene ends.
   * All the nodes created until then are destroyed.
   *
   * Return a function to undo the rest: timers, sounds, elements of the page. It runs first, while the nodes are still there.
   */
  readonly enter: (engine: Engine, data: Data, loaded: Loaded) => void | (() => void)
}

interface ActiveScene {
  scene: Scene
  data: unknown
  /** The nodes that were there before it. */
  others: Set<NodeRef>
}

interface SceneState {
  active: ActiveScene | null
  /** Counts the switches, so that only the last one is applied. */
  lastRequest: number
  isClosed: boolean
}

const states = new WeakMap<Engine, SceneState>()

function getState(engine: Engine): SceneState {
  const known = states.get(engine)
  if (known)
    return known
  const state: SceneState = { active: null, lastRequest: 0, isClosed: false }
  states.set(engine, state)
  // As a plugin, to hear about the end of the engine even when another plugin makes the first switch.
  engine.use({
    id: 'scenes',
    install: () => () => {
      state.isClosed = true
      state.active = null
    },
  })
  return state
}

/**
 * Describes a scene, with the types of what it receives.
 *
 * @example
 * ```ts
 * const level = defineScene({
 *   name: 'level',
 *   load: async (engine, { number }: { number: number }) => (await fetch(`level-${number}.json`)).json(),
 *   enter(engine, { number }, data) {
 *     loadScene(engine, data)
 *     engine.addSystem('fixed-step', enemySystem, { name: 'enemies' })
 *     const music = playMusic(number)
 *     return () => music.stop()
 *   },
 * })
 * ```
 */
export function defineScene<Data = void, Loaded = void>(scene: Scene<Data, Loaded>): Scene<Data, Loaded> {
  return scene
}

/**
 * Ends the current scene and starts another one. Call it from anywhere, also from a system:
 * the switch is made between two frames, once the new scene has loaded.
 *
 * When it is called again before that, only the last call counts.
 *
 * @example
 * ```ts
 * switchScene(engine, level, { number: 2 })
 * ```
 *
 * @returns A promise of `true` once the scene has started, or `false` when a newer switch has replaced it or
 * the engine was destroyed. It rejects when `load` or `enter` fails. When `load` fails, the current scene goes on.
 */
export async function switchScene<Data, Loaded>(engine: Engine, scene: Scene<Data, Loaded>, ...[data]: undefined extends Data ? [data?: Data] : [data: Data]): Promise<boolean> {
  const state = getState(engine)
  const request = ++state.lastRequest
  // Even without anything to load, this waits for the end of the running frame.
  const loaded = await scene.load?.(engine, data as Data)
  if (state.isClosed || request !== state.lastRequest)
    return false

  endScene(engine, state)
  startScene(engine, state, scene, data, loaded)
  return true
}

/**
 * Starts the current scene again, with the same data. It loads again too.
 *
 * @example
 * ```ts
 * if (isKeyPressed(engine, 'ENTER'))
 *   restartScene(engine)
 * ```
 */
export async function restartScene(engine: Engine): Promise<boolean> {
  const { active, isClosed } = getState(engine)
  if (isClosed)
    return false
  if (!active)
    throw new EngineError(engine, 'ENGINE:FAILURE', 'There is no scene to restart: call switchScene first')
  return switchScene(engine, active.scene, active.data)
}

/** The current scene, or null before the first one. */
export function getScene(engine: Engine): Scene | null {
  return states.get(engine)?.active?.scene ?? null
}

function startScene(engine: Engine, state: SceneState, scene: Scene, data: unknown, loaded: unknown): void {
  const others = new Set<NodeRef>()
  for (let id = 0; id < engine.graph.maxNodes; id++) {
    if (engine.graph.isValid(id))
      others.add(getNodeRef(engine, id))
  }
  state.active = { scene, data, others }
  try {
    engine.use({ id: `scene:${scene.name}`, install: () => scene.enter(engine, data, loaded) })
  }
  catch (error) {
    endScene(engine, state)
    throw error
  }
}

function endScene(engine: Engine, state: SceneState): void {
  if (!state.active)
    return
  const { scene, others } = state.active
  // Before the nodes: their end must not look like something that happens in the game.
  engine.uninstall(`scene:${scene.name}`)
  state.active = null
  for (let id = 0; id < engine.graph.maxNodes; id++) {
    if (engine.graph.isValid(id) && !others.has(getNodeRef(engine, id)))
      engine.graph.destroyNode(id)
  }
}
