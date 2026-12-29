import { EngineError } from '@ineka/engine'

/** The version of the format written by `saveScene`. */
export const VERSION = 1

/** The saved values of a trait, by field. The ones that are not there have their default value. */
export type TraitData = Record<string, unknown>

/** A saved node, with its children in order. */
export interface NodeData {
  /** Only there when another node refers to this one, or with the `keepIds` option of `saveScene`. */
  id?: number
  /** By trait name. `null` is for a trait that another one adds, but that was removed from the node. */
  traits?: Record<string, TraitData | null>
  children?: NodeData[]
}

/** A tree of nodes as plain JSON, ready for `JSON.stringify`. */
export interface SceneData {
  version: number
  nodes: NodeData[]
}

function isPlain(value: object): value is Record<string, unknown> {
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/** Copies arrays and plain objects, so that two nodes never share one. Class instances are kept as they are. */
export function copy(value: unknown): unknown {
  if (typeof value !== 'object' || value === null)
    return value
  if (Array.isArray(value))
    return value.map(copy)
  // Also for the default values, which can hold them.
  if (value instanceof Map)
    return new Map(Array.from(value, ([key, item]) => [key, copy(item)]))
  if (value instanceof Set)
    return new Set(Array.from(value, copy))
  return isPlain(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item)])) : value
}

/** Copies a value that has to survive `JSON.stringify`. Throws an error that names what cannot. */
export function toJson(value: unknown, parents: readonly unknown[] = []): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean')
    return value
  if (typeof value === 'number' && Number.isFinite(value))
    return value
  if (typeof value !== 'object')
    throw new TypeError(typeof value === 'number' || value === undefined ? String(value) : `a ${typeof value}`)
  if (parents.includes(value))
    throw new TypeError('an object that contains itself')

  const path = [...parents, value]
  // Not with `map`, which skips holes.
  if (Array.isArray(value))
    return Array.from(value, item => toJson(item, path))
  if (!isPlain(value))
    throw new TypeError(`an instance of ${value.constructor?.name || 'a class'}`)
  // JSON leaves out undefined properties, and reading them gives the same.
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).map(([key, item]) => [key, toJson(item, path)]))
}

/** Whether two values have the same content. */
export function isSame(a: unknown, b: unknown): boolean {
  if (Object.is(a, b))
    return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Object.getPrototypeOf(a) !== Object.getPrototypeOf(b))
    return false
  if (Array.isArray(a))
    return a.length === (b as unknown[]).length && a.every((item, index) => isSame(item, (b as unknown[])[index]))
  if (a instanceof Map || a instanceof Set)
    return isSame([...a], [...b as Set<unknown>])
  if (!isPlain(a))
    return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && isSame(a[key], (b as Record<string, unknown>)[key]))
}

export function failure(message: string, problems: Iterable<string> = []): EngineError {
  return new EngineError(null, 'ENGINE:FAILURE', [message, ...problems].join('\n- '))
}
