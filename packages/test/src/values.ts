import type { Engine, NodeId, TraitInstance } from '@ineka/engine'
import type { Address, Place } from './address'
import { NO_NODE } from '@ineka/engine'
import { AddressError, findNode, findPlace, getAddress, parseAddress } from './address'

const MAX_DEPTH = 4
const MAX_ITEMS = 30
const MAX_TEXT = 500

/** Any value as short JSON: what cannot be written is described, and what is long is cut. */
export function toJson(value: unknown, depth: number = 0): unknown {
  switch (typeof value) {
    case 'number':
      return Number.isFinite(value) ? round(value) : String(value)
    case 'string':
      return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}… (${value.length} characters)` : value
    case 'boolean':
    case 'undefined':
      return value
    case 'bigint':
      return `${value}n`
    case 'function':
      return `[function ${value.name || 'anonymous'}]`
    case 'symbol':
      return String(value)
  }
  if (value === null)
    return null
  try {
    return objectToJson(value as object, depth)
  }
  catch {
    return '[unreadable]'
  }
}

function objectToJson(value: object, depth: number): unknown {
  if (value instanceof Error)
    return `${value.name}: ${value.message}`
  if (value instanceof Date)
    return value.toISOString()
  const list = Array.isArray(value) || value instanceof Set || ArrayBuffer.isView(value) ? Array.from(value as Iterable<unknown>) : null
  if (list) {
    if (depth >= MAX_DEPTH)
      return `[${list.length} items]`
    const items = list.slice(0, MAX_ITEMS).map(item => toJson(item, depth + 1))
    return list.length > MAX_ITEMS ? [...items, `… ${list.length - MAX_ITEMS} more`] : items
  }
  const prototype = Object.getPrototypeOf(value)
  // A sprite or a sound leads to half of the memory of the page.
  if (!(value instanceof Map) && prototype !== Object.prototype && prototype !== null)
    return `[${prototype.constructor?.name || 'object'}]`
  if (depth >= MAX_DEPTH)
    return '[object]'
  // A getter is code of the game: looking at it could change something.
  const entries = value instanceof Map
    ? [...value]
    : Object.entries(Object.getOwnPropertyDescriptors(value)).filter(([, { enumerable }]) => enumerable).map(([key, { get, value: item }]) => [key, get ?? item])
  const json = Object.fromEntries(entries.slice(0, MAX_ITEMS).map(([key, item]) => [String(key), toJson(item, depth + 1)]))
  if (entries.length > MAX_ITEMS)
    json['…'] = `${entries.length - MAX_ITEMS} more`
  return json
}

/** Without the noise of 32-bit numbers: 0.1 and not 0.10000000149011612. */
export function round(value: number): number {
  return Math.abs(value) < 1e-4 || Math.abs(value) >= 1e7 ? Number(value.toPrecision(6)) : Math.round(value * 1e4) / 1e4
}

/** A field of a node as JSON: booleans are `true` or `false`, and references are addresses. */
export function readField(engine: Engine, trait: TraitInstance, key: string, id: NodeId): unknown {
  const column = trait.def.columns.find(other => other.key === key)!
  const value = trait.data[key][id]
  if (column.isNodeRef) {
    const target = engine.graph.resolveRef(value)
    return target === NO_NODE ? null : getAddress(engine, target)
  }
  return column.kind === 'boolean' ? value === 1 : value
}

export function readPlace(engine: Engine, { trait, key, id, rest }: Place): unknown {
  let value = readField(engine, trait, key, id)
  for (const part of rest)
    value = value instanceof Map ? value.get(part) : (value as Record<string, unknown> | null | undefined)?.[part]
  return value
}

/** The value at an address, as it is in the game. */
export function getValue(engine: Engine, address: string | Address): unknown {
  const parsed = typeof address === 'string' ? parseAddress(address) : address
  if (parsed.path.length === 0)
    throw new AddressError(`${address} is a node: add a trait and a field, as in ${parsed.name ?? `#${parsed.id}`}.Transform.x`)
  return readPlace(engine, findPlace(engine, parsed, findNode(engine, parsed)))
}

/** Changes the value at an address. The type has to be the one of the field. */
export function setValue(engine: Engine, address: string, value: unknown): void {
  const parsed = parseAddress(address)
  const id = findNode(engine, parsed)
  if (parsed.path.length === 0)
    throw new AddressError(`${address} is a node: add a trait and a field, as in ${address}.Transform.x`)
  const { trait, key, rest } = findPlace(engine, parsed, id)
  const column = trait.def.columns.find(other => other.key === key)!
  const refuse = (expected: string): never => {
    throw new AddressError(`${trait.def.name}.${key} takes ${expected}, not ${JSON.stringify(value)}`)
  }

  if (rest.length > 0) {
    const holder = rest.slice(0, -1).reduce<any>((object, part) => object?.[part], trait.data[key][id])
    if (typeof holder !== 'object' || holder === null)
      throw new AddressError(`${address} leads nowhere: ${trait.def.name}.${key} is ${JSON.stringify(toJson(trait.data[key][id]))}`)
    holder[rest.at(-1)!] = value
  }
  else if (column.isNodeRef) {
    if (value !== null && typeof value !== 'string')
      refuse('the address of a node, or null')
    trait.data[key][id] = value === null ? NO_NODE : engine.graph.getRef(findNode(engine, parseAddress(value as string)))
  }
  else if (column.kind === 'number') {
    if (typeof value !== 'number' || Number.isNaN(value))
      refuse('a number')
    trait.data[key][id] = value
  }
  else if (column.kind === 'boolean') {
    if (typeof value !== 'boolean')
      refuse('true or false')
    trait.data[key][id] = value ? 1 : 0
  }
  else {
    if (typeof column.default === 'string' && typeof value !== 'string')
      refuse('a text')
    trait.data[key][id] = value
  }
  // It was put there: it did not move there.
  engine.snap(id)
}
