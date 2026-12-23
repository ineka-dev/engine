import type { NodeId } from '../types/node'
import type { Engine } from './Engine'
import type { Column, NumberField } from './fields'
import { EngineError } from '../errors/EngineError'
import { NO_NODE } from '../types/node'
import { cloneDefault, createColumn, isDecimal } from './fields'

export type TraitDataSchema = Record<string, any>

/** The memory layout of a trait: one array per field, indexed by node ID. */
export type TraitArrays<T extends TraitDataSchema> = {
  [K in keyof T]: T[K] extends NumberField<infer A> ? A
    : T[K] extends number ? Float32Array
      : T[K] extends boolean ? Uint8Array
        : Array<T[K]>
}

/** The values a trait can be created with. */
export type TraitValues<T extends TraitDataSchema> = {
  [K in keyof T]: T[K] extends NumberField<any> ? number : T[K]
}

/** Attaches a trait to a node being created. */
export interface TraitInitializer {
  (engine: Engine, nodeId: NodeId): void
  readonly def?: TraitDefinition<any>
  /** The values it was called with. */
  readonly initial?: Readonly<Record<string, unknown>>
}

/** How `@ineka/editor` shows a field. */
export interface FieldEditorHint {
  /** Show a slider. It needs `min` and `max`. */
  type?: 'slider'
  min?: number
  max?: number
  step?: number
  readonly?: boolean
}

/** How `@ineka/editor` shows a trait. Plain data: it costs nothing when the editor is not there. */
export interface TraitEditorHints {
  hidden?: boolean
  fields?: Record<string, FieldEditorHint>
}

export interface TraitConfig<T extends TraitDataSchema = any> {
  /** A stable name, used by tools and to identify the trait in saved data. */
  name?: string
  /** Traits a node must already have. */
  requires?: TraitDefinition<any>[]
  /** Traits added with this one when the node lacks them. */
  autoAdd?: TraitDefinition<any>[]
  /**
   * What is left out of saved data: the names of the fields that are computed again, or `true` for
   * a trait that only makes sense while the game runs.
   */
  transient?: true | string[]
  /**
   * The number fields that `fixed-step` systems change little by little, and that must look smooth.
   * As for `Transform`, they hold a value between the last two steps during the `render` phase.
   *
   * @example
   * ```ts
   * const Turret = defineTrait({ angle: 0, recoil: 0 }, { interpolate: { angle: 'angle', recoil: 'number' } })
   * ```
   */
  interpolate?: { [K in keyof T]?: FieldInterpolation }
  /** The ID of the plugin that gives it an effect: tools can tell when it is not installed. */
  plugin?: string
  editor?: TraitEditorHints
}

/** How a field goes from one value to the next: straight, or the short way around for an angle in radians. */
export type FieldInterpolation = 'number' | 'angle'

let nextTraitId = 0
const traitsByName = new Map<string, TraitDefinition<any>>()

/** Finds a trait by the name given to `defineTrait`, to read saved data. */
export function findTrait(name: string): TraitDefinition<any> | undefined {
  return traitsByName.get(name)
}

/**
 * A Stateless Trait Definition.
 * Defines the schema and dependencies of a data component globally.
 *
 * @example
 * ```ts
 * const myDef: TraitDefinition<{ x: number }> = defineTrait({ x: 0 })
 * ```
 */
export interface TraitDefinition<T extends TraitDataSchema> {
  readonly id: number
  readonly name: string
  readonly schema: T
  /** The fields, in the order of the schema. */
  readonly columns: readonly Column[]
  readonly requires: readonly TraitDefinition<any>[]
  readonly autoAdd: readonly TraitDefinition<any>[]
  readonly transient: true | readonly string[]
  readonly interpolate?: Readonly<Record<string, FieldInterpolation>>
  readonly plugin?: string
  readonly editor?: TraitEditorHints
  /** Factory function to attach the trait to a node during creation */
  (initial?: Partial<TraitValues<T>>): TraitInitializer
}

/**
 * Defines a Data-Oriented Trait globally.
 * This does not allocate memory. Memory is allocated lazily by the Engine when used.
 *
 * Numbers are stored as 32-bit floats: use `i32()`, `f64()` or `nodeRef()` when that is not enough.
 * Arrays and plain objects are copied for each node.
 *
 * @example <caption>Data Trait</caption>
 * ```ts
 * export const Velocity = defineTrait({ x: 0, y: 0 }, { name: 'Velocity' })
 * ```
 *
 * @example <caption>Marker Trait (Zero Data)</caption>
 * ```ts
 * export const Enemy = defineTrait({}, { name: 'Enemy' })
 * ```
 *
 * @example <caption>With Dependencies</caption>
 * ```ts
 * export const Physics = defineTrait({ mass: 1 }, { autoAdd: [Transform, Velocity] })
 * ```
 *
 * @param schema The schema defining the data layout of the trait.
 * @param config Optional name, dependencies and editor hints.
 * @returns A globally unique TraitDefinition.
 */
export function defineTrait<T extends TraitDataSchema>(
  schema: T,
  config: TraitConfig<NoInfer<T>> = {},
): TraitDefinition<T> {
  const id = nextTraitId++

  const def = ((initial?: Partial<TraitValues<T>>): TraitInitializer => {
    const initializer = (engine: Engine, nodeId: NodeId): void => engine.get(def).addNode(nodeId, initial)
    return Object.assign(initializer, { def, initial })
  }) as TraitDefinition<T>

  const columns = Object.entries(schema).map(([key, value]) => createColumn(key, value))
  for (const key of Object.keys(config.interpolate ?? {})) {
    if (!isDecimal(schema[key]))
      throw new TypeError(`Cannot interpolate ${key} in ${config.name ?? `trait ${id}`}: only number and f64() fields can be`)
  }

  // `name` is read-only on functions, so it has to be defined and not assigned.
  Object.defineProperties(def, {
    id: { value: id },
    name: { value: config.name ?? `Trait ${id}` },
    schema: { value: schema },
    columns: { value: columns },
    requires: { value: config.requires ?? [] },
    autoAdd: { value: config.autoAdd ?? [] },
    transient: { value: config.transient ?? [] },
    interpolate: { value: config.interpolate },
    plugin: { value: config.plugin },
    editor: { value: config.editor },
  })
  if (config.name)
    traitsByName.set(config.name, def)
  return def
}

/**
 * The data of one trait in one engine: its columns, and which nodes have it.
 *
 * @example
 * ```ts
 * const velocity = engine.get(Velocity)
 * velocity.data.x[nodeId] = 5
 * ```
 */
export class TraitInstance<T extends TraitDataSchema = any> {
  /**
   * One array per field, indexed by node ID.
   *
   * The arrays are replaced when the graph grows. Inside a loop, keep `const x = trait.data.x`,
   * but do not keep it across node creations: it could point to the previous array.
   */
  public readonly data: TraitArrays<T>

  /**
   * The nodes that have this trait, packed at the start of the array.
   * It changes as soon as a trait is added or removed: loop over a query to be safe from that.
   */
  public activeNodes: Int32Array
  public activeNodeCount: number = 0

  private _sparse: Int32Array
  private _adding: NodeId = NO_NODE
  private _addHooks: ((nodeId: NodeId) => void)[] = []
  private _removeHooks: ((nodeId: NodeId) => void)[] = []

  constructor(private readonly _engine: Engine, public readonly def: TraitDefinition<T>) {
    const capacity = _engine.graph.maxNodes
    this.activeNodes = new Int32Array(capacity)
    this._sparse = new Int32Array(capacity).fill(NO_NODE)

    const data: Record<string, ArrayLike<unknown>> = {}
    for (const column of def.columns)
      data[column.key] = column.allocate(capacity)
    this.data = data as TraitArrays<T>
  }

  /** Calls a function each time a node receives this trait, once its data is set. Returns a function that stops it. */
  public onAdd(hook: (nodeId: NodeId) => void): () => void {
    this._addHooks = [...this._addHooks, hook]
    const off = (): void => {
      this._addHooks = this._addHooks.filter(other => other !== hook)
    }
    this._engine.onUninstall(off)
    return off
  }

  /**
   * Calls a function each time a node loses this trait, also when the node is destroyed.
   * The data of the node is still readable: this is the place to release what it holds.
   */
  public onRemove(hook: (nodeId: NodeId) => void): () => void {
    this._removeHooks = [...this._removeHooks, hook]
    const off = (): void => {
      this._removeHooks = this._removeHooks.filter(other => other !== hook)
    }
    this._engine.onUninstall(off)
    return off
  }

  /**
   * Whether a node has this trait. This is the fastest check for hot loops,
   * when the instance is kept outside of the loop.
   */
  public hasNode(nodeId: NodeId): boolean {
    return nodeId >= 0 && this._sparse[nodeId] !== NO_NODE
  }

  /** Adds the trait to a node, with the traits of `autoAdd`. Does nothing when the node already has it. */
  public addNode(nodeId: NodeId, initial?: Partial<TraitValues<T>>): void {
    // The second check stops traits that automatically add each other.
    if (this.hasNode(nodeId) || this._adding === nodeId)
      return
    if (!this._engine.graph.isValid(nodeId))
      throw new EngineError(this._engine, 'NODE:FAILURE', `Cannot add ${this.def.name}: node ${nodeId} does not exist or has been destroyed`)

    for (const required of this.def.requires) {
      if (!this._engine.has(nodeId, required) && !this.def.autoAdd.includes(required))
        throw new EngineError(this._engine, 'NODE:FAILURE', `Cannot add ${this.def.name}: node ${nodeId} is missing the required trait ${required.name}. Give it to the node first, or add it to the autoAdd of ${this.def.name}`)
    }

    this._adding = nodeId
    try {
      for (const dependency of this.def.autoAdd)
        this._engine.get(dependency).addNode(nodeId)
    }
    finally {
      this._adding = NO_NODE
    }

    this._sparse[nodeId] = this.activeNodeCount
    this.activeNodes[this.activeNodeCount++] = nodeId

    const data = this.data as Record<string, unknown[]>
    for (const column of this.def.columns) {
      const value = initial?.[column.key]
      data[column.key][nodeId] = value === undefined
        ? cloneDefault(column.default)
        : column.kind === 'boolean' ? (value ? 1 : 0) : value
    }

    this._engine.notifyTraitAdded(nodeId, this.def.id)
    for (const hook of this._addHooks)
      hook(nodeId)
  }

  /** Removes the trait from a node. Does nothing when the node does not have it. */
  public removeNode(nodeId: NodeId): void {
    if (!this.hasNode(nodeId))
      return

    const index = this._sparse[nodeId]
    const last = this.activeNodes[--this.activeNodeCount]
    this.activeNodes[index] = last
    this._sparse[last] = index
    this._sparse[nodeId] = NO_NODE

    this._engine.notifyTraitRemoved(nodeId, this.def.id)
    for (const hook of this._removeHooks)
      hook(nodeId)

    // Let go of the objects, so that they can be garbage collected.
    const data = this.data as Record<string, unknown[]>
    for (const column of this.def.columns) {
      if (column.kind === 'object')
        data[column.key][nodeId] = column.empty
    }
  }

  /** @internal */
  public resize(capacity: number): void {
    const activeNodes = new Int32Array(capacity)
    activeNodes.set(this.activeNodes)
    this.activeNodes = activeNodes

    const sparse = new Int32Array(capacity).fill(NO_NODE)
    sparse.set(this._sparse)
    this._sparse = sparse

    const data = this.data as Record<string, ArrayLike<unknown>>
    for (const column of this.def.columns)
      data[column.key] = column.allocate(capacity, data[column.key])
  }
}
