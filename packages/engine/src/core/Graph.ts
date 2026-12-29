import type { NodeId, NodeRef } from '../types/node'
import { EngineError } from '../errors/EngineError'
import { NO_NODE } from '../types/node'

/** A slot nobody uses. */
const FREE = 0
/** A node in use. */
const ALIVE = 1
/** A node whose destruction has started: it can still be read, but no longer changed. */
const DYING = 2

/** A NodeRef is `generation * MAX_NODES + id`, which stays exact in a double. */
const MAX_NODES = 2 ** 24

function growLinks(source: Int32Array, capacity: number): Int32Array {
  const grown = new Int32Array(capacity).fill(NO_NODE)
  grown.set(source)
  return grown
}

/**
 * The node hierarchy, stored as flat arrays indexed by node ID.
 *
 * Read the arrays freely, but only change them through the methods:
 * they keep the links consistent and reject changes that would create a cycle.
 */
export class Graph {
  /** The number of nodes the graph can hold before it grows. */
  public maxNodes: number
  /** The parent of each node. */
  public parent: Int32Array
  /** The first child of each node. */
  public firstChild: Int32Array
  /** The last child of each node. */
  public lastChild: Int32Array
  /** The next sibling of each node. */
  public nextSibling: Int32Array
  /** The previous sibling of each node. */
  public prevSibling: Int32Array

  /** The number of nodes in use. */
  public activeNodeCount: number = 0
  /** A node that cannot be destroyed or attached to another one. */
  public root: NodeId = NO_NODE

  private _state: Uint8Array
  private _generation: Uint32Array
  private _nextIndex: number = 0
  private _freeIds: NodeId[] = []
  private _heldIds: NodeId[] = []
  private _isHoldingIds: boolean = false

  /** Called after the graph has grown. */
  public onResize: ((newCapacity: number) => void) | null = null
  /** Called when a node is created. */
  public onCreateNode: ((nodeId: NodeId) => void) | null = null
  /** Called for each destroyed node, children before their parent, while its data is still readable. */
  public onDestroyNode: ((nodeId: NodeId) => void) | null = null
  /** Called after a child is attached to a parent. */
  public onAddChild: ((parentId: NodeId, childId: NodeId) => void) | null = null
  /** Called after a child is detached from a parent. */
  public onRemoveChild: ((parentId: NodeId, childId: NodeId) => void) | null = null

  constructor(maxNodes: number = 10000) {
    if (!Number.isInteger(maxNodes) || maxNodes < 1 || maxNodes > MAX_NODES)
      throw new EngineError(null, 'NODE:FAILURE', `The graph capacity must be between 1 and ${MAX_NODES}, got ${maxNodes}`)

    this.maxNodes = maxNodes
    this.parent = new Int32Array(maxNodes).fill(NO_NODE)
    this.firstChild = new Int32Array(maxNodes).fill(NO_NODE)
    this.lastChild = new Int32Array(maxNodes).fill(NO_NODE)
    this.nextSibling = new Int32Array(maxNodes).fill(NO_NODE)
    this.prevSibling = new Int32Array(maxNodes).fill(NO_NODE)
    this._state = new Uint8Array(maxNodes)
    this._generation = new Uint32Array(maxNodes)
  }

  /** Whether this ID belongs to a live node. A node being destroyed is no longer valid. */
  public isValid(nodeId: NodeId): boolean {
    return this._state[nodeId] === ALIVE
  }

  /** Allocates a node, reusing the ID of a destroyed one when there is one. */
  public createNode(): NodeId {
    let id: NodeId
    if (this._freeIds.length > 0) {
      id = this._freeIds.pop()!
    }
    else {
      if (this._nextIndex >= this.maxNodes)
        this._grow()
      id = this._nextIndex++
    }

    this._state[id] = ALIVE
    this.activeNodeCount++
    this.onCreateNode?.(id)
    return id
  }

  /**
   * Makes the next nodes take the lowest free IDs first. Without it, they take the ones that were freed last,
   * and a level that is built twice gets other IDs the second time.
   *
   * Call it between two frames: a system still holds the IDs of the nodes that it destroys.
   */
  public sortFreeIds(): void {
    this._freeIds.sort((a, b) => b - a)
  }

  /** A reference that stays safe after the node is destroyed. */
  public getRef(nodeId: NodeId): NodeRef {
    return this.isValid(nodeId) ? this._generation[nodeId] * MAX_NODES + nodeId : NO_NODE
  }

  /** The node behind a reference, or `NO_NODE` once it has been destroyed. */
  public resolveRef(ref: NodeRef): NodeId {
    if (!(ref >= 0))
      return NO_NODE
    const id = ref % MAX_NODES
    return this.isValid(id) && this._generation[id] === Math.floor(ref / MAX_NODES) ? id : NO_NODE
  }

  /**
   * Attaches a child at the end of a parent's children, detaching it from its previous parent.
   * Does nothing when it is already a child of this parent.
   */
  public addChild(parentId: NodeId, childId: NodeId): void {
    this._assertValid(parentId)
    this._assertValid(childId)
    if (this.parent[childId] === parentId)
      return
    if (childId === this.root)
      throw new EngineError(null, 'NODE:FAILURE', 'The root node cannot be attached to another node')
    for (let ancestor = parentId; ancestor !== NO_NODE; ancestor = this.parent[ancestor]) {
      if (ancestor === childId)
        throw new EngineError(null, 'NODE:FAILURE', `Node ${childId} cannot be attached to itself or to its descendant ${parentId}`)
    }

    const previousParent = this.parent[childId]
    if (previousParent !== NO_NODE)
      this.removeChild(previousParent, childId)

    const last = this.lastChild[parentId]
    this.parent[childId] = parentId
    this.prevSibling[childId] = last
    this.lastChild[parentId] = childId
    if (last === NO_NODE)
      this.firstChild[parentId] = childId
    else
      this.nextSibling[last] = childId

    this.onAddChild?.(parentId, childId)
  }

  /** Detaches a child from its parent. The child stays alive, with its own children. */
  public removeChild(parentId: NodeId, childId: NodeId): void {
    this._assertValid(childId)
    if (this.parent[childId] !== parentId)
      throw new EngineError(null, 'NODE:FAILURE', `Node ${childId} is not a child of node ${parentId}`)

    this._unlink(childId)
    this.onRemoveChild?.(parentId, childId)
  }

  /**
   * Destroys a node and all its descendants, and recycles their IDs.
   * Does nothing when the node is already destroyed.
   */
  public destroyNode(nodeId: NodeId): void {
    if (!this.isValid(nodeId))
      return
    if (nodeId === this.root)
      throw new EngineError(null, 'NODE:FAILURE', 'The root node cannot be destroyed, use engine.destroy() instead')

    const parentId = this.parent[nodeId]
    if (parentId !== NO_NODE) {
      this.removeChild(parentId, nodeId)
      // A listener may have destroyed it in the meantime.
      if (!this.isValid(nodeId))
        return
    }

    // Marking the whole subtree first makes it safe for listeners to destroy any part of it.
    for (let current = nodeId; current !== NO_NODE; current = this._nextInSubtree(nodeId, current))
      this._state[current] = DYING

    let current = nodeId
    while (true) {
      while (this.firstChild[current] !== NO_NODE)
        current = this.firstChild[current]

      const next = this.parent[current]
      this.onDestroyNode?.(current)
      this._free(current)
      if (current === nodeId)
        return
      current = next
    }
  }

  /** Destroys every node, the root and detached nodes included. */
  public clear(): void {
    this.root = NO_NODE
    for (let id = 0; id < this._nextIndex; id++) {
      if (this.isValid(id) && this.parent[id] === NO_NODE)
        this.destroyNode(id)
    }
  }

  /**
   * Calls a function for a node, then for each of its descendants, parents before children.
   * The hierarchy can be changed from the callback: destroyed nodes are skipped.
   */
  public cascade(nodeId: NodeId, callback: (nodeId: NodeId) => void): void {
    if (!this.isValid(nodeId))
      return

    const refs: NodeRef[] = []
    for (let current = nodeId; current !== NO_NODE; current = this._nextInSubtree(nodeId, current))
      refs.push(this.getRef(current))
    for (const ref of refs) {
      const id = this.resolveRef(ref)
      if (id !== NO_NODE)
        callback(id)
    }
  }

  /**
   * Keeps the IDs of destroyed nodes out of use until `releaseIds`,
   * so that an ID never changes meaning while a system is running.
   * @internal
   */
  public holdIds(): void {
    this._isHoldingIds = true
  }

  /** @internal */
  public releaseIds(): void {
    this._isHoldingIds = false
    for (const id of this._heldIds)
      this._freeIds.push(id)
    this._heldIds.length = 0
  }

  private _assertValid(nodeId: NodeId): void {
    if (!this.isValid(nodeId))
      throw new EngineError(null, 'NODE:FAILURE', `Node ${nodeId} does not exist or has been destroyed`)
  }

  /** The node after `current` in a depth-first walk of `top`, or `NO_NODE` at the end. */
  private _nextInSubtree(top: NodeId, current: NodeId): NodeId {
    if (this.firstChild[current] !== NO_NODE)
      return this.firstChild[current]
    while (current !== top) {
      if (this.nextSibling[current] !== NO_NODE)
        return this.nextSibling[current]
      current = this.parent[current]
    }
    return NO_NODE
  }

  private _unlink(childId: NodeId): void {
    const parentId = this.parent[childId]
    const prev = this.prevSibling[childId]
    const next = this.nextSibling[childId]

    if (prev === NO_NODE)
      this.firstChild[parentId] = next
    else
      this.nextSibling[prev] = next

    if (next === NO_NODE)
      this.lastChild[parentId] = prev
    else
      this.prevSibling[next] = prev

    this.parent[childId] = NO_NODE
    this.prevSibling[childId] = NO_NODE
    this.nextSibling[childId] = NO_NODE
  }

  /** Frees a node that has no children left. */
  private _free(nodeId: NodeId): void {
    if (this.parent[nodeId] !== NO_NODE)
      this._unlink(nodeId)

    this._state[nodeId] = FREE
    this._generation[nodeId]++
    this.activeNodeCount--
    if (this._isHoldingIds)
      this._heldIds.push(nodeId)
    else
      this._freeIds.push(nodeId)
  }

  private _grow(): void {
    if (this.maxNodes >= MAX_NODES)
      throw new EngineError(null, 'NODE:FAILURE', `The graph cannot hold more than ${MAX_NODES} nodes`)

    const capacity = Math.min(this.maxNodes * 2, MAX_NODES)
    this.parent = growLinks(this.parent, capacity)
    this.firstChild = growLinks(this.firstChild, capacity)
    this.lastChild = growLinks(this.lastChild, capacity)
    this.nextSibling = growLinks(this.nextSibling, capacity)
    this.prevSibling = growLinks(this.prevSibling, capacity)

    const state = new Uint8Array(capacity)
    state.set(this._state)
    this._state = state

    const generation = new Uint32Array(capacity)
    generation.set(this._generation)
    this._generation = generation

    this.maxNodes = capacity
    this.onResize?.(capacity)
  }
}
