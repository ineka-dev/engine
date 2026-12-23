import type { WebSocketClient } from 'vite'
import type { Recording, ScriptFunction, Trace } from '../functions'
import type { ToolResult } from '../protocol'
import type { Pages } from './pages'
import { explainFunctions } from '../functions'

/** What the debugging protocol of Chrome gives: https://chromedevtools.github.io/devtools-protocol */
export interface CpuProfile {
  /** In microseconds. */
  startTime: number
  nodes: { id: number, callFrame: { functionName: string, url: string, lineNumber: number, columnNumber: number }, children?: number[] }[]
  samples: number[]
  timeDeltas: number[]
}

type Send = (method: string, params?: object) => Promise<any>

interface Session {
  readonly send: Send
  readonly close: () => void
}

/** In milliseconds. */
const INTERVAL = 0.25
const TIMEOUT = 3000
/** What the browser does without a function, by the name that it has here. */
const STATES: Record<string, string | null> = { '(root)': null, '(idle)': null, '(program)': '(the browser itself)', '(garbage collector)': '(garbage collector)' }

/**
 * Measures with the debugging port of a browser that the developer has started with one. It looks much
 * more often than a page can, and loses nothing. It only talks to this machine, and only to the pages
 * of this server.
 */
export async function measureWithDebugger(pages: Pages, port: unknown, args: Record<string, unknown>, base: string): Promise<ToolResult> {
  if (!Number.isInteger(port) || Number(port) < 1 || Number(port) > 65535)
    throw new Error('The port has to be the number given to --remote-debugging-port')
  const { client, session } = await findPage(pages, Number(port))
  try {
    await session.send('Performance.enable')
    await session.send('Profiler.enable')
    await session.send('Profiler.setSamplingInterval', { interval: INTERVAL * 1000 })
    await session.send('Profiler.start')
    const result = await pages.call('game_performance', args, client)
    const { profile } = await session.send('Profiler.stop')
    if (result.isError)
      return result
    const { metrics } = await session.send('Performance.getMetrics') as { metrics: { name: string, value: number }[] }
    const openedAt = metrics.find(({ name }) => name === 'NavigationStart')!.value * 1000
    const report = JSON.parse(result.text) as { functions: Recording }
    return { text: JSON.stringify({ ...report, functions: await explainFunctions(readProfile(profile, openedAt), report.functions, base) }) }
  }
  finally {
    session.close()
  }
}

/** On the clock of the page, which starts when it is opened. */
export function readProfile({ startTime, nodes, samples, timeDeltas }: CpuProfile, openedAt: number): Trace {
  const indexes = new Map(nodes.map(({ id }, index) => [id, index]))
  const parents = new Map(nodes.flatMap(({ children = [] }, index) => children.map(child => [child, index] as const)))
  const isNothing = nodes.map(({ callFrame }) => STATES[callFrame.functionName] === null)
  let time = startTime / 1000 - openedAt
  return {
    functions: nodes.map(({ callFrame: { functionName, url, lineNumber, columnNumber } }): ScriptFunction =>
      url ? { name: functionName, url, line: lineNumber + 1, column: columnNumber + 1 } : { name: STATES[functionName] ?? functionName }),
    stacks: nodes.map(({ id }, index) => {
      const parent = parents.get(id)
      return { function: index, parent: parent === undefined || isNothing[parent] ? undefined : parent }
    }),
    samples: samples.map((id, index) => {
      time += timeDeltas[index] / 1000
      const stack = indexes.get(id)!
      return { time, stack: isNothing[stack] ? undefined : stack }
    }),
  }
}

/** The page of the game that is open in the browser of this port. The same address can also be open in another one. */
async function findPage(pages: Pages, port: number): Promise<{ client: WebSocketClient, session: Session }> {
  let targets: { id: string, type: string, url: string }[]
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(TIMEOUT) })).json()
  }
  catch {
    throw new Error(`No browser answers on the port ${port} of this machine. Start Chrome with --remote-debugging-port=${port} and --user-data-dir=<an empty folder>, open the game in it, then try again`)
  }
  const games = [...pages.infos].filter(([, { hasGame }]) => hasGame)
  const isOurs = (url: string): boolean => games.some(([, info]) => URL.parse(info.url)?.origin === URL.parse(url)?.origin)
  for (const { id, type, url } of targets) {
    if (type !== 'page' || !isOurs(url))
      continue
    const session = await connect(`ws://127.0.0.1:${port}/devtools/page/${encodeURIComponent(id)}`)
    try {
      const { result } = await session.send('Runtime.evaluate', { expression: 'performance.timeOrigin' })
      const [client] = games.find(([, { openedAt }]) => openedAt === result.value) ?? []
      if (client)
        return { client, session }
    }
    catch {}
    session.close()
  }
  throw new Error(`The browser on the port ${port} does not show the game. Open its address there, then try again`)
}

async function connect(url: string): Promise<Session> {
  const socket = new WebSocket(url)
  const calls = new Map<number, { resolve: (result: unknown) => void, reject: (error: Error) => void }>()
  let nextId = 1
  const isOpen = new Promise<void>((resolve, reject) => {
    socket.addEventListener('open', () => resolve())
    socket.addEventListener('close', () => {
      const error = new Error('The browser with the debugging port has closed the connection')
      reject(error)
      calls.forEach(call => call.reject(error))
      calls.clear()
    })
  })
  socket.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(String(data))
    const call = calls.get(id)
    calls.delete(id)
    if (error)
      call?.reject(new Error(`The browser says: ${error.message}`))
    else
      call?.resolve(result)
  })
  await isOpen
  return {
    send: (method, params) => new Promise((resolve, reject) => {
      const id = nextId++
      calls.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    }),
    close: () => socket.close(),
  }
}
