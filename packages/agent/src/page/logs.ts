import { toJson } from '@ineka/test'

export interface Log {
  level: 'debug' | 'info' | 'warn' | 'error'
  text: string
  /** How many times in a row it was logged. */
  count: number
}

const MAX_LOGS = 200
const LEVELS = { debug: 'debug', log: 'info', info: 'info', warn: 'warn', error: 'error' } as const

/** Keeps the last messages of the console, and the errors nobody catches. */
export function recordLogs(): Log[] {
  const logs: Log[] = []
  const add = (level: Log['level'], values: readonly unknown[]): void => {
    const text = values.map(describe).join(' ')
    const last = logs.at(-1)
    if (last?.level === level && last.text === text) {
      last.count++
      return
    }
    logs.push({ level, text, count: 1 })
    if (logs.length > MAX_LOGS)
      logs.shift()
  }

  for (const [method, level] of Object.entries(LEVELS) as [keyof typeof LEVELS, Log['level']][]) {
    /* eslint-disable no-console -- to record it */
    const original = console[method]
    console[method] = (...values: unknown[]) => {
      original.apply(console, values)
      add(level, values)
    }
    /* eslint-enable no-console */
  }
  window.addEventListener('error', (event) => {
    // A script or a picture that cannot be loaded says so on its element, and nowhere else.
    const { target, error, message } = event
    if (target instanceof HTMLElement)
      add('error', [`Could not load ${(target as { src?: string }).src || `a ${target.localName}`}`])
    else
      add('error', [error ?? message])
  }, true)
  window.addEventListener('unhandledrejection', event => add('error', ['Uncaught (in promise)', event.reason]))
  return logs
}

function describe(value: unknown): string {
  if (typeof value === 'string')
    return value
  if (value instanceof Error)
    return [`${value.name}: ${value.message}`, ...findPlaces(value)].join('\n')
  return JSON.stringify(toJson(value)) ?? 'undefined'
}

/** Where it comes from in the code of the game, without the frames of its libraries. */
function findPlaces({ stack = '', cause }: Error): string[] {
  const places = stack.split('\n')
    .filter(line => /:\d+:\d+/.test(line) && !/node_modules|\/@vite|\/@fs\//.test(line))
    .slice(0, 4)
    .map(line => line.trim().replace(/https?:\/\/[^/]+\//, '').replace(/\?[^:)]*/, ''))
  return cause instanceof Error ? [...places, ...findPlaces(cause)].slice(0, 4) : places
}
