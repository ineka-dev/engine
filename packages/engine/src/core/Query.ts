import type { NodeId } from '../types/node'
import type { Engine } from './Engine'
import type { TraitDefinition, TraitInstance } from './Trait'
import { NO_NODE } from '../types/node'

export type TraitInstances<T extends readonly TraitDefinition<any>[]> = {
  [K in keyof T]: T[K] extends TraitDefinition<infer S> ? TraitInstance<S> : never
}

/**
 * The nodes that have all the requested traits, kept up to date by the engine.
 *
 * **A query never changes while a system runs.** Nodes can be created and destroyed freely
 * inside the loop: new nodes join the query when the system ends, and removed ones leave it then.
 * In a loop of your own, use `matches` to skip a node that an earlier iteration destroyed;
 * `defineSystem` does it for you.
 *
 * @example
 * ```ts
 * const moving = engine.query(Transform, Velocity)
 * const [transform, velocity] = moving.traits
 * for (let i = 0; i < moving.activeNodeCount; i++) {
 *   const id = moving.activeNodes[i]
 *   transform.data.x[id] += velocity.data.x[id]
 * }
 * ```
 */
export class Query<T extends readonly TraitDefinition<any>[] = any> {
  /** The instances of the requested traits, in the order they were requested. */
  public readonly traits: TraitInstances<T>

  /** The matching nodes, packed at the start of the array. */
  public activeNodes: Int32Array
  /** The number of matching nodes. */
  public activeNodeCount: number = 0

  private _sparse: Int32Array
  /** One bitmask per chunk of 32 traits. */
  private _masks: number[] = []

  constructor(private readonly _engine: Engine, public readonly defs: T) {
    this.traits = defs.map(def => _engine.get(def)) as unknown as TraitInstances<T>

    for (const { id } of defs) {
      const chunk = id >>> 5
      while (this._masks.length <= chunk)
        this._masks.push(0)
      this._masks[chunk] |= 1 << (id & 31)
    }

    const capacity = _engine.graph.maxNodes
    this.activeNodes = new Int32Array(capacity)
    this._sparse = new Int32Array(capacity).fill(NO_NODE)
    this._collect()
  }

  /** Whether a node has all the traits of this query right now. */
  public matches(nodeId: NodeId): boolean {
    const signatures = this._engine.signatures
    for (let i = 0; i < this._masks.length; i++) {
      if ((signatures[i][nodeId] & this._masks[i]) !== this._masks[i])
        return false
    }
    return this._masks.length > 0
  }

  /**
   * Adds or removes a node, depending on whether it matches.
   * @internal
   */
  public sync(nodeId: NodeId): void {
    const index = this._sparse[nodeId]
    if (this.matches(nodeId) === (index !== NO_NODE))
      return

    if (index === NO_NODE) {
      this._add(nodeId)
      return
    }
    const last = this.activeNodes[--this.activeNodeCount]
    this.activeNodes[index] = last
    this._sparse[last] = index
    this._sparse[nodeId] = NO_NODE
  }

  /** @internal */
  public resize(capacity: number): void {
    const activeNodes = new Int32Array(capacity)
    activeNodes.set(this.activeNodes)
    this.activeNodes = activeNodes

    const sparse = new Int32Array(capacity).fill(NO_NODE)
    sparse.set(this._sparse)
    this._sparse = sparse
  }

  private _add(nodeId: NodeId): void {
    this._sparse[nodeId] = this.activeNodeCount
    this.activeNodes[this.activeNodeCount++] = nodeId
  }

  private _collect(): void {
    const instances = this.traits as unknown as TraitInstance[]
    if (instances.length === 0)
      return

    const rarest = instances.reduce((a, b) => (b.activeNodeCount < a.activeNodeCount ? b : a))
    for (let i = 0; i < rarest.activeNodeCount; i++) {
      if (this.matches(rarest.activeNodes[i]))
        this._add(rarest.activeNodes[i])
    }
  }
}
