import type { NodeRef } from '../types/node'
import { NO_NODE } from '../types/node'

export type NumberArray = Float32Array | Float64Array | Int32Array | Uint8Array

/** A number field that is stored in something else than the default `Float32Array`. */
export interface NumberField<A extends NumberArray = NumberArray> {
  readonly ArrayType: new (length: number) => A
  readonly default: number
}

class Field<A extends NumberArray> implements NumberField<A> {
  public readonly default: number

  constructor(public readonly ArrayType: new (length: number) => A, defaultValue: number) {
    this.default = defaultValue
  }
}

/** Told apart from other numbers, because a node has another ID once it is loaded from saved data. */
class NodeRefField extends Field<Float64Array> {}

/** A 64-bit float field, for values that need more than 7 significant digits. */
export function f64(defaultValue: number = 0): NumberField<Float64Array> {
  return new Field(Float64Array, defaultValue)
}

/** A 32-bit integer field, for IDs, counters and flags. */
export function i32(defaultValue: number = 0): NumberField<Int32Array> {
  return new Field(Int32Array, defaultValue)
}

/**
 * A field that remembers another node. Empty (`NO_NODE`) by default.
 *
 * @example
 * ```ts
 * const Homing = defineTrait({ target: nodeRef() })
 * homing.data.target[missile] = getNodeRef(engine, enemy)
 * const target = resolveNodeRef(engine, homing.data.target[missile])
 * if (target !== NO_NODE) { ... }
 * ```
 */
export function nodeRef(): NumberField<Float64Array> {
  return new NodeRefField(Float64Array, NO_NODE satisfies NodeRef)
}

/**
 * Whether a value of a schema is a field that can hold any number: not an integer or a node.
 * @internal
 */
export function isDecimal(value: unknown): boolean {
  return typeof value === 'number'
    || (value instanceof Field && !(value instanceof NodeRefField) && value.ArrayType !== Int32Array)
}

export type ColumnKind = 'number' | 'boolean' | 'object'

/** How one field of a trait schema is stored. */
export interface Column {
  readonly key: string
  readonly kind: ColumnKind
  /** Whether it holds a `NodeRef`, see {@link nodeRef}. */
  readonly isNodeRef: boolean
  readonly default: unknown
  /** What the array holds for a node without the trait. */
  readonly empty: unknown
  readonly allocate: (capacity: number, previous?: ArrayLike<unknown>) => ArrayLike<unknown>
}

function typedAllocator(ArrayType: new (length: number) => NumberArray, defaultValue: number): Column['allocate'] {
  return (capacity, previous) => {
    const array = new ArrayType(capacity).fill(defaultValue)
    if (previous)
      array.set(previous as ArrayLike<number>)
    return array
  }
}

/** @internal */
export function createColumn(key: string, value: unknown): Column {
  if (value instanceof Field)
    return { key, kind: 'number', isNodeRef: value instanceof NodeRefField, default: value.default, empty: value.default, allocate: typedAllocator(value.ArrayType, value.default) }
  if (typeof value === 'number')
    return { key, kind: 'number', isNodeRef: false, default: value, empty: value, allocate: typedAllocator(Float32Array, value) }
  if (typeof value === 'boolean')
    return { key, kind: 'boolean', isNodeRef: false, default: value ? 1 : 0, empty: value ? 1 : 0, allocate: typedAllocator(Uint8Array, value ? 1 : 0) }

  const empty = typeof value === 'object' ? null : value
  return {
    key,
    kind: 'object',
    isNodeRef: false,
    default: value,
    empty,
    allocate: (capacity, previous) => {
      const array: unknown[] = Array.from({ length: capacity }).fill(empty)
      if (previous) {
        for (let i = 0; i < previous.length; i++)
          array[i] = previous[i]
      }
      return array
    },
  }
}

/**
 * Copies a default value, so that two nodes never share the same array or object.
 * Class instances (a texture, a sound) are kept as they are.
 * @internal
 */
export function cloneDefault(value: unknown): unknown {
  if (typeof value !== 'object' || value === null)
    return value
  if (Array.isArray(value))
    return value.map(cloneDefault)
  if (value instanceof Map)
    return new Map(Array.from(value, ([key, item]) => [key, cloneDefault(item)]))
  if (value instanceof Set)
    return new Set(Array.from(value, cloneDefault))

  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null)
    return value
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneDefault(item)]))
}
