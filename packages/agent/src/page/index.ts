import type { Engine } from '@ineka/engine'
import type { GameDriver } from '@ineka/test'
import type { AgentLink, ChatChange, ChatState, PageInfo, ToolResult } from '../protocol'
import type { Log } from './logs'
import { Transform } from '@ineka/engine'
import { drive } from '@ineka/test'
import { EVENTS } from '../protocol'
import { createBadge } from './badge'
import { Hints } from './hints'
import { recordLogs } from './logs'
import { runTool } from './run'

/** The part of `import.meta.hot` that is used here. */
interface Hot {
  on: (event: string, listener: (data: any) => void) => void
  send: (event: string, data?: unknown) => void
}

/** How long a game has to create its first nodes, in milliseconds. */
const START_TIMEOUT = 5000

/** Connects the games of this page to the server. The Vite plugin calls it before the code of the game. */
export function start(hot: Hot, token: string): void {
  const logs: Log[] = recordLogs()
  const hints = new Hints()
  let driver: GameDriver | null = null
  /** Whether the game has something in it. */
  let isReady = false
  let state: ChatState | null = null
  const listeners = new Set<() => void>()

  const badge = createBadge(() => {
    driver?.release()
    badge.show(false)
  })

  const link: AgentLink = {
    get state() { return state },
    onChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    request: request => hot.send(EVENTS.chat, { token, request }),
  }

  const sayHello = (): void => {
    const info: PageInfo = { title: document.title, url: location.href, isVisible: document.visibilityState === 'visible', hasGame: driver !== null, openedAt: performance.timeOrigin }
    hot.send(EVENTS.hello, { token, info })
  }

  ;(globalThis as { __INEKA_DEVTOOLS__?: (engine: Engine) => void }).__INEKA_DEVTOOLS__ = (engine) => {
    driver = drive(engine)
    isReady = false
    engine.context.agent = link
    hints.setEngine(engine)
    engine.on('start', () => badge.show(false))
    engine.on('destroy', () => {
      if (driver?.engine !== engine)
        return
      driver.dispose()
      driver = null
      badge.show(false)
      sayHello()
    })
    sayHello()
  }

  hot.on(EVENTS.call, async ({ id, name, args }: { id: number, name: string, args: Record<string, unknown> }) => {
    let result: ToolResult
    try {
      if (name === 'game_control' && args.action === 'reload') {
        // Also when no game has started. The next call then waits for the one that comes.
        driver = null
        sayHello()
        setTimeout(() => location.reload(), 50)
        result = { text: 'The page loads again.' }
      }
      else if (name === 'release') {
        driver?.release()
        result = { text: '' }
      }
      else if (!driver) {
        result = { isError: true, text: `The page is open but no game has started in it.${logs.length > 0 ? ` Its console says:\n${logs.slice(-10).map(({ level, text }) => `[${level}] ${text}`).join('\n')}` : ''}` }
      }
      else {
        if (!isReady && name !== 'game_logs')
          await waitForScene(driver.engine)
        isReady = true
        result = await runTool({ driver, logs, hints }, name, args)
      }
    }
    catch (error) {
      result = { isError: true, text: error instanceof Error ? error.message : String(error) }
    }
    badge.show(driver?.isHeld ?? false)
    hot.send(EVENTS.result, { token, id, result })
  })

  hot.on(EVENTS.chatChange, (change: ChatChange) => {
    state = applyChange(state, change)
    for (const listener of listeners)
      listener()
  })

  hot.on(EVENTS.hints, (project: string[]) => hints.setProject(project))

  // Also after the server has started again.
  hot.on('vite:ws:connect', sayHello)
  document.addEventListener('visibilitychange', sayHello)
  window.addEventListener('focus', sayHello)
  sayHello()
}

/** The engine is there before its first scene, which may have files to load. */
async function waitForScene(engine: Engine): Promise<void> {
  const end = Date.now() + START_TIMEOUT
  const isEmpty = (): boolean => {
    const { scenes } = engine.context as { scenes?: { pending: unknown } }
    return Boolean(scenes?.pending) || engine.get(Transform).activeNodeCount === 0
  }
  while (isEmpty() && Date.now() < end)
    await new Promise(resolve => setTimeout(resolve, 20))
}

export function applyChange(state: ChatState | null, change: ChatChange): ChatState | null {
  if (change.type === 'state')
    return change.state
  if (!state)
    return null
  if (change.type === 'status')
    return { ...state, status: change.status }
  const { entry } = change
  const index = state.entries.findLastIndex(({ id }) => id === entry.id)
  return { ...state, entries: index === -1 ? [...state.entries, entry] : state.entries.with(index, entry) }
}
