import { shallowRef, triggerRef } from 'vue'
import { formatValue } from './format'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'input' | 'output'

export interface LogEntry {
  id: number
  level: LogLevel
  text: string
  time: Date
  /** How many times in a row it was logged. */
  count: number
}

const MAX_ENTRIES = 500

const METHODS = { debug: 'debug', log: 'info', info: 'info', warn: 'warn', error: 'error' } as const

/** Keeps the last messages. Values are turned into text at once, so nothing is kept alive by the log. */
export class LogStore {
  public readonly entries = shallowRef<LogEntry[]>([])
  private _nextId = 0
  private _isUpdateQueued = false

  public add(level: LogLevel, values: readonly unknown[]): void {
    const text = values.map(value => typeof value === 'string' ? value : formatValue(value)).join(' ')
    const entries = this.entries.value
    const last = entries.at(-1)
    if (last && last.level === level && last.text === text && level !== 'input') {
      last.count++
      last.time = new Date()
    }
    else {
      entries.push({ id: this._nextId++, level, text, time: new Date(), count: 1 })
      if (entries.length > MAX_ENTRIES)
        entries.splice(0, entries.length - MAX_ENTRIES)
    }
    this._notify()
  }

  public clear(): void {
    this.entries.value = []
  }

  /** A game that logs in a loop must not redraw the list each time. */
  private _notify(): void {
    if (this._isUpdateQueued)
      return
    this._isUpdateQueued = true
    setTimeout(() => {
      this._isUpdateQueued = false
      triggerRef(this.entries)
    }, 50)
  }
}

export interface LogCapture {
  store: LogStore
  stop: () => void
}

/** Copies what the page logs, and the errors nobody catches, into a store. */
export function captureLogs(target: Console = console): LogCapture {
  const store = new LogStore()
  const originals = new Map<keyof typeof METHODS, (...values: unknown[]) => void>()
  let isStopped = false
  const replacements = new Map<keyof typeof METHODS, (...values: unknown[]) => void>()

  for (const method of Object.keys(METHODS) as (keyof typeof METHODS)[]) {
    const original = target[method]
    const replacement = (...values: unknown[]): void => {
      original.apply(target, values)
      if (!isStopped)
        store.add(METHODS[method], values)
    }
    originals.set(method, original)
    replacements.set(method, replacement)
    target[method] = replacement
  }

  const onError = (event: ErrorEvent): void => store.add('error', [event.error ?? event.message])
  const onRejection = (event: PromiseRejectionEvent): void => store.add('error', ['Uncaught (in promise)', event.reason])
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)

  return {
    store,
    stop() {
      isStopped = true
      for (const [method, original] of originals) {
        // Another tool may have replaced it since: leave that one in place, which may still call ours.
        if (target[method] === replacements.get(method))
          target[method] = original
      }
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    },
  }
}
