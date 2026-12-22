import type { Frame } from './layout'
import { reactive, watch } from 'vue'

/** The windows that can be opened over the game. */
export type WindowId = 'scene' | 'console' | 'performance' | 'chat'

/** Everything that floats over the game and can be moved. */
export type FloatingId = WindowId | 'toolbar'

/** How the editor is laid out: the same for all the games of an address. */
export interface LayoutSettings {
  isOpen: boolean
  windows: Record<WindowId, boolean>
  /** Where everything floats, once moved or resized. */
  frames: Partial<Record<FloatingId, Partial<Frame>>>
  /** How tall the list of nodes can be, over the properties of the selected ones. */
  listHeight: number
  isSelecting: boolean
  /** Only warnings and errors in the console. */
  isProblemsOnly: boolean
}

/** What was being done in one game. */
export interface GameSettings {
  layers: string[]
  /** What was typed in the console, the oldest first. */
  history: string[]
  /** The message that is being written. */
  chatDraft: string
  /** Whether it was being typed: the page loads again each time an agent changes the game. */
  isChatFocused: boolean
  /** What was last chosen in the command palette, the latest first. */
  recent: string[]
  /** The speed chosen in the editor, or 0 to leave the one of the game. */
  speed: number
  /** The names of the systems that were turned off. */
  systemsOff: string[]
  selection: { id: number, name: string }[]
  /** The open rows of the list of nodes. */
  expanded: string[]
}

export type Settings = LayoutSettings & GameSettings

export const STORAGE_KEY = 'ineka-editor'
/** Moving a window changes the settings many times per second. */
const SAVE_DELAY = 200

function getLayoutDefaults(): LayoutSettings {
  return {
    isOpen: false,
    // The game comes first: nothing covers it until it is asked for.
    windows: { scene: false, console: false, performance: false, chat: false },
    frames: {},
    listHeight: 240,
    isSelecting: true,
    isProblemsOnly: false,
  }
}
const getGameDefaults = (): GameSettings => ({ layers: [], history: [], chatDraft: '', isChatFocused: false, recent: [], speed: 0, systemsOff: [], selection: [], expanded: [] })

export interface SettingsStore {
  settings: Settings
  /** Puts the windows back where they were the first time. */
  resetLayout: () => void
  /** Forgets everything, but leaves the editor open. */
  reset: () => void
  /** Saves now, and stops saving. */
  dispose: () => void
}

/** The settings of the editor, remembered from one visit to the next. */
export function useSettings(isOpen: boolean, game: string): SettingsStore {
  // Every project in development has the same address: what belongs to a game is under its name.
  const gameKey = `${STORAGE_KEY}:${game}`
  const settings = reactive<Settings>({
    ...restore({ ...getLayoutDefaults(), isOpen }, STORAGE_KEY),
    ...restore(getGameDefaults(), gameKey),
  })

  const save = (): void => {
    const pick = (defaults: object): string => JSON.stringify(Object.fromEntries(Object.keys(defaults).map(key => [key, settings[key as keyof Settings]])))
    try {
      localStorage.setItem(STORAGE_KEY, pick(getLayoutDefaults()))
      localStorage.setItem(gameKey, pick(getGameDefaults()))
    }
    catch {
      // Storage can be blocked or full: the editor works without it.
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = (): void => {
    if (timer === undefined)
      return
    clearTimeout(timer)
    timer = undefined
    save()
  }
  const unwatch = watch(settings, () => {
    timer ??= setTimeout(flush, SAVE_DELAY)
  }, { flush: 'sync', deep: true })
  // A reload right after a change must not lose it.
  globalThis.addEventListener?.('pagehide', flush)

  return {
    settings,
    resetLayout() {
      const { windows, frames, listHeight } = getLayoutDefaults()
      Object.assign(settings, { windows, frames, listHeight })
    },
    reset() {
      Object.assign(settings, getLayoutDefaults(), getGameDefaults(), { isOpen: settings.isOpen })
    },
    dispose() {
      flush()
      unwatch()
      globalThis.removeEventListener?.('pagehide', flush)
    },
  }
}

/** What was saved, as far as it still looks like what is expected: storage can hold anything. */
function restore<T extends object>(defaults: T, key: string): T {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    return merge(defaults, saved)
  }
  catch {
    return defaults
  }
}

function merge<T extends object>(defaults: T, saved: unknown): T {
  if (!isRecord(saved))
    return defaults
  const result = { ...defaults } as Record<string, unknown>
  for (const [key, initial] of Object.entries(defaults)) {
    const value = saved[key]
    if (isRecord(initial))
      result[key] = Object.keys(initial).length > 0 ? merge(initial, value) : isRecord(value) && Object.values(value).every(isRecord) ? value : initial
    else if (Array.isArray(initial) ? Array.isArray(value) : typeof value === typeof initial)
      result[key] = value
  }
  return result as T
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
