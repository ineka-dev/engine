import type { Command } from './commands'
import { getUsage } from './commands'
import { formatValue } from './format'
import { getSignature, isClass, scan } from './signature'

export interface Suggestion {
  label: string
  /** What it is, or what it does. */
  detail: string
  /** What is written in the console when it is chosen. */
  insert: string
}

export interface Completion {
  /** Where the word that is being typed starts. */
  from: number
  suggestions: Suggestion[]
}

/** What the console can reach. */
export interface Scope {
  values: Record<string, unknown>
  commands: ReadonlyMap<string, Command>
  isTrait?: (value: unknown) => boolean
  /** The result of a call that is known to change nothing. Other calls are not followed. */
  call?: (owner: unknown, method: string, argument: unknown) => unknown
}

const MAX_SUGGESTIONS = 50

const NAME = /^[a-z_$][\w$]*$/i
/** A value that can be read without running anything: `engine.get(Transform).data.x`. */
const PATH = /(?<![\w$.)\]])[a-z_$][\w$]*(?:\??\.[a-z_$][\w$]*|\[[\w$]+\]|\([a-z_$][\w$]*\))*$/i

/** The names of the browser worth suggesting: there are about a thousand. */
const GLOBALS = ['Array', 'JSON', 'Math', 'Number', 'Object', 'String', 'console', 'document', 'localStorage', 'performance', 'window']

/**
 * What the word before the cursor can become.
 * It never runs the code of the game, not even a getter: typing must not change anything.
 */
export function complete(code: string, cursor: number, scope: Scope): Completion {
  const before = code.slice(0, cursor)
  const word = /[\w$]*$/.exec(before)![0]
  const from = cursor - word.length
  const none: Completion = { from, suggestions: [] }
  // Inside a text, or a number.
  if (scan(before).isInText || /^\d/.test(word))
    return none

  const isMember = /\??\.$/.exec(before.slice(0, from))
  // A list of everything is only useful after a dot.
  if (!isMember && !word)
    return none

  const candidates = isMember
    ? getMembers(resolve(before.slice(0, isMember.index), scope), word.startsWith('_'))
    : getNames(scope)

  const suggestions = candidates
    .map((candidate, index) => ({ ...candidate, index, rank: getRank(candidate.name, word) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, MAX_SUGGESTIONS)
    .map(({ name, value, detail }) => toSuggestion(name, value, detail, scope, code[cursor] === '('))

  // Nothing left to complete.
  if (suggestions.length === 1 && suggestions[0].insert === word)
    return none
  return { from, suggestions }
}

/** How to call the function whose arguments are being typed. */
export function getCallHint(code: string, cursor: number, scope: Scope): string | null {
  const before = code.slice(0, cursor)
  const start = scan(before).open.findLast(index => before[index] === '(')
  const path = start === undefined ? null : PATH.exec(before.slice(0, start))
  if (!path)
    return null

  const command = scope.commands.get(path[0])
  if (command)
    return command.description ? `${getUsage(command)}  ${command.description}` : getUsage(command)
  const value = resolve(path[0], scope)
  const signature = typeof value === 'function' ? getSignature(value as () => unknown) : null
  return signature && `${path[0].split('.').at(-1)}${signature}`
}

interface Candidate {
  name: string
  value: unknown
  detail?: string
}

function getNames({ values, commands, isTrait }: Scope): Candidate[] {
  const own = Object.keys(values)
    .filter(name => !commands.has(name))
    .map(name => ({ name, value: values[name] }))
    .sort((a, b) => Number(isTrait?.(b.value) ?? false) - Number(isTrait?.(a.value) ?? false))
  return [
    ...Array.from(commands.values(), ({ name, run, description }) => ({ name, value: run, detail: description })),
    ...own,
    ...GLOBALS.filter(name => name in globalThis && !(name in values)).map(name => ({ name, value: undefined, detail: '' })),
  ]
}

/** The properties and methods of a value, the closest first. */
function getMembers(target: unknown, withPrivate: boolean): Candidate[] {
  const members = new Map<string, Candidate>()
  if (target === undefined || target === null)
    return []
  try {
    for (let owner: object | null = new Object(target); owner; owner = Object.getPrototypeOf(owner)) {
      if (owner === Object.prototype || owner === Function.prototype)
        break
      // Not the thousands of numbers of a column.
      if (Array.isArray(owner) || ArrayBuffer.isView(owner))
        continue
      for (const name of Object.getOwnPropertyNames(owner)) {
        if (members.has(name) || !NAME.test(name) || name === 'constructor' || (name.startsWith('_') && !withPrivate))
          continue
        const property = Object.getOwnPropertyDescriptor(owner, name)
        members.set(name, { name, value: property?.value, detail: property && 'value' in property ? undefined : '' })
      }
    }
  }
  catch {
    // Some objects refuse to be looked at.
  }
  return [...members.values()]
}

/** The value of a path, or undefined when finding it would run code. */
function resolve(code: string, scope: Scope): unknown {
  const path = PATH.exec(code)?.[0]
  if (!path)
    return undefined

  let owner: unknown
  let value: unknown
  let name = ''
  for (const [part, index, argument, member] of path.matchAll(/\[([\w$]+)\]|\(([\w$]+)\)|([\w$]+)/g)) {
    const previous = value
    if (argument) {
      value = scope.call?.(owner, name, readName(argument, scope))
    }
    else if (index) {
      value = read(previous, String(/^\d/.test(index) ? index : readName(index, scope)))
    }
    else {
      value = owner === undefined && name === '' ? readName(member, scope) : read(previous, member)
      name = part
    }
    if (value === undefined || value === null)
      return undefined
    owner = argument ? value : previous ?? value
  }
  return value
}

function readName(name: string, { values, commands }: Scope): unknown {
  if (Object.hasOwn(values, name))
    return values[name]
  if (commands.has(name))
    return commands.get(name)!.run
  return GLOBALS.includes(name) ? (globalThis as Record<string, unknown>)[name] : read(globalThis, name)
}

/** Reads a property, unless it is computed by a getter. */
function read(target: unknown, name: string): unknown {
  if (target === undefined || target === null)
    return undefined
  try {
    for (let owner: object | null = new Object(target); owner; owner = Object.getPrototypeOf(owner)) {
      const property = Object.getOwnPropertyDescriptor(owner, name)
      if (property)
        return property.value
    }
  }
  catch {
    // As above.
  }
  return undefined
}

/** Lower is better, and -1 does not match. */
function getRank(name: string, word: string): number {
  if (name.startsWith(word))
    return 0
  const lowerName = name.toLowerCase()
  const lowerWord = word.toLowerCase()
  if (lowerName.startsWith(lowerWord))
    return 1
  // One letter is in the middle of almost everything.
  return word.length > 1 && lowerName.includes(lowerWord) ? 2 : -1
}

function toSuggestion(name: string, value: unknown, detail: string | undefined, scope: Scope, isCalled: boolean): Suggestion {
  if (scope.isTrait?.(value))
    return { label: name, detail: 'trait', insert: name }
  if (typeof value !== 'function')
    return { label: name, detail: detail ?? describe(value), insert: name }
  if (isClass(value))
    return { label: name, detail: 'class', insert: name }

  const signature = getSignature(value as () => unknown)
  return {
    label: `${name}${signature ?? '()'}`,
    detail: detail ?? '',
    insert: isCalled ? name : signature === '()' ? `${name}()` : `${name}(`,
  }
}

/** At the depth where the content of objects is left out. */
function describe(value: unknown): string {
  return value === undefined ? '' : formatValue(value, 2)
}
