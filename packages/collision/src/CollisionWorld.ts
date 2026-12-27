import type { Engine, NodeId, TraitInstance } from '@ineka/engine'
import type { Hit } from './manifold'
import { getTransformParent, NO_NODE, Transform } from '@ineka/engine'
import { Collider } from './Collider'
import { ContactPair } from './ContactPair'
import { Grid } from './Grid'
import { createManifold } from './manifold'
import { collide, sweep } from './narrow'
import { Shapes } from './Shapes'

/**
 * Where the shapes are and which ones touch. Games use the functions of this package:
 * this is for packages that build on it, such as `@ineka/physics`.
 */
export class CollisionWorld {
  /** The shapes, as of the last step. */
  public readonly shapes: Shapes
  /** The nodes that touch now. Skip the pairs with `isEnded`: one of the nodes was destroyed since. */
  public readonly touching: ContactPair[] = []
  /** The ones that touch since this step. */
  public readonly started: ContactPair[] = []
  /** The ones that touched at the last step, but not at this one. */
  public ended: ContactPair[] = []
  /** The result of the last `sweep`. */
  public readonly hit: Hit = { time: 0, normalX: 0, normalY: 0 }

  private readonly _grid: Grid
  private readonly _collider: TraitInstance<typeof Collider.schema>
  private readonly _transform: TraitInstance<typeof Transform.schema>
  private readonly _manifold = createManifold()
  /** The contacts of each node, the ones that have just ended included. */
  private _contacts: (ContactPair[] | undefined)[] = []
  /** What was destroyed or lost its shape since the last step. */
  private _broken: ContactPair[] = []
  /** The nodes that moved since the last step, new ones included. */
  private readonly _moved: NodeId[] = []
  private _hasMoved: Uint8Array
  /** Nodes that have received a shape that is not computed yet. */
  private readonly _added: NodeId[] = []

  constructor(private readonly _engine: Engine, unitsPerMeter?: number) {
    this._collider = _engine.get(Collider)
    this._transform = _engine.get(Transform)
    this.shapes = new Shapes(_engine, unitsPerMeter)
    this._grid = new Grid(this.shapes)
    this._hasMoved = new Uint8Array(_engine.graph.maxNodes)

    for (let i = 0; i < this._collider.activeNodeCount; i++)
      this._added.push(this._collider.activeNodes[i])
    this._collider.onAdd(nodeId => void this._added.push(nodeId))
    this._collider.onRemove(nodeId => this._remove(nodeId))
    this._transform.onRemove(nodeId => this._remove(nodeId))
    // Before the traits are removed: they tell what the node was.
    _engine.on('nodeDestroyed', nodeId => this._forget(nodeId))
  }

  /** Finds what touches now. */
  public step(): void {
    this._detachEnded()
    this._readShapes()

    let count = 0
    for (const pair of this.touching) {
      if (pair.isEnded)
        continue
      const { a, b } = pair
      if ((this._hasMoved[a] || this._hasMoved[b]) && !(this.canTouch(a, b) && collide(this.shapes, a, b, this._manifold))) {
        pair.isEnded = true
        this.ended.push(pair)
        continue
      }
      if (this._hasMoved[a] || this._hasMoved[b])
        pair.update(this._manifold, this._isSensor(a, b))
      this.touching[count++] = pair
    }
    this.touching.length = count

    // Two nodes that have not moved touch as before: there is nothing to look for.
    for (const nodeId of this._moved) {
      if (this._hasMoved[nodeId] && this._grid.has(nodeId))
        this._findContacts(nodeId)
    }
    for (const nodeId of this._moved)
      this._hasMoved[nodeId] = 0
    this._moved.length = 0
  }

  /** The contacts of a node, or nothing. Skip the ones with `isEnded`. */
  public getContacts(nodeId: NodeId): readonly ContactPair[] | undefined {
    return this._contacts[nodeId]
  }

  /** The contact between two nodes, when they touch. */
  public findContact(a: NodeId, b: NodeId): ContactPair | undefined {
    const contactsA = this._contacts[a]
    const contactsB = this._contacts[b]
    if (!contactsA || !contactsB)
      return undefined
    const [contacts, other] = contactsA.length < contactsB.length ? [contactsA, b] : [contactsB, a]
    for (let i = 0; i < contacts.length; i++) {
      const pair = contacts[i]
      if ((pair.a === other || pair.b === other) && !pair.isEnded)
        return pair
    }
    return undefined
  }

  /** Whether the layers of two nodes let them touch. A node never touches the ones it is attached to. */
  public canTouch(a: NodeId, b: NodeId): boolean {
    const { layer, mask } = this._collider.data
    return (layer[a] & mask[b]) !== 0 && (layer[b] & mask[a]) !== 0 && !this._isAbove(a, b) && !this._isAbove(b, a)
  }

  /** Whether two nodes block each other. */
  public canBlock(a: NodeId, b: NodeId): boolean {
    return a !== b && !this._isSensor(a, b) && this.canTouch(a, b)
  }

  /**
   * Finds the shapes near one that moves in a straight line, itself included.
   * The array is used again by the next search.
   * @param index The node, or `shapes.scratch`.
   * @param dx How far it moves.
   * @param dy How far it moves.
   * @param margin How much further to look.
   */
  public search(index: number, dx: number, dy: number, margin: number = 0): readonly NodeId[] {
    this.readAdded()
    const { x, y, boundsX, boundsY } = this.shapes
    this._grid.search(x[index], y[index], x[index] + dx, y[index] + dy, boundsX[index] + margin, boundsY[index] + margin)
    return this._grid.found
  }

  /** Whether a shape that moves hits another one that does not. The details are in `hit`. */
  public sweep(index: number, dx: number, dy: number, other: NodeId, depth: number = this.shapes.depths.hit, touched: ContactPair | null = null, least: number = 0): boolean {
    return sweep(this.shapes, index, dx, dy, other, depth, this.hit, touched, least)
  }

  /** Reads where a node is now, when a system has just moved it. */
  public refresh(nodeId: NodeId): void {
    this.readAdded()
    this._resize()
    if (this.shapes.readLocal(nodeId))
      this._markMoved(nodeId)
  }

  /** Moves a node by a distance in the world, whatever it is attached to. */
  public translate(nodeId: NodeId, dx: number, dy: number): void {
    const { data } = this._transform
    const parentId = getTransformParent(this._engine, nodeId)
    if (parentId === NO_NODE) {
      data.x[nodeId] += dx
      data.y[nodeId] += dy
      return
    }
    const cos = Math.cos(data.worldRotation[parentId])
    const sin = Math.sin(data.worldRotation[parentId])
    data.x[nodeId] += (dx * cos + dy * sin) / (data.worldScaleX[parentId] || 1)
    data.y[nodeId] += (dy * cos - dx * sin) / (data.worldScaleY[parentId] || 1)
  }

  private _isSensor(a: NodeId, b: NodeId): boolean {
    const { isSensor } = this._collider.data
    return isSensor[a] !== 0 || isSensor[b] !== 0
  }

  private _isAbove(ancestor: NodeId, nodeId: NodeId): boolean {
    const { parent } = this._engine.graph
    let current = parent[nodeId]
    while (current !== NO_NODE && current !== ancestor)
      current = parent[current]
    return current === ancestor
  }

  private _findContacts(nodeId: NodeId): void {
    const nearby = this.search(nodeId, 0, 0)
    for (let i = 0; i < nearby.length; i++) {
      const other = nearby[i]
      // When both have moved, the pair is found twice.
      if (other === nodeId || (this._hasMoved[other] && other < nodeId))
        continue
      if (!collide(this.shapes, nodeId, other, this._manifold) || this.findContact(nodeId, other) || !this.canTouch(nodeId, other))
        continue
      const pair = new ContactPair(nodeId, other)
      pair.update(this._manifold, this._isSensor(nodeId, other))
      this.touching.push(pair)
      this.started.push(pair)
      ;(this._contacts[nodeId] ??= []).push(pair)
      ;(this._contacts[other] ??= []).push(pair)
    }
  }

  private _readShapes(): void {
    this._engine.updateWorldTransforms()
    this._resize()
    this._added.length = 0
    const query = this._engine.query(Transform, Collider)
    for (let i = 0; i < query.activeNodeCount; i++) {
      const nodeId = query.activeNodes[i]
      if (this.shapes.read(nodeId))
        this._markMoved(nodeId)
    }
  }

  /** Computes the new shapes, so that a node can be found as soon as it is created. */
  public readAdded(): void {
    if (this._added.length === 0)
      return
    this._resize()
    for (const nodeId of this._added) {
      if (this._collider.hasNode(nodeId) && this._transform.hasNode(nodeId) && this.shapes.readLocal(nodeId))
        this._markMoved(nodeId)
    }
    this._added.length = 0
  }

  private _markMoved(nodeId: NodeId): void {
    this._grid.update(nodeId)
    if (this._hasMoved[nodeId])
      return
    this._hasMoved[nodeId] = 1
    this._moved.push(nodeId)
  }

  private _resize(): void {
    const capacity = this._engine.graph.maxNodes
    if (this._hasMoved.length === capacity)
      return
    this.shapes.resize()
    this._grid.resize()
    const hasMoved = new Uint8Array(capacity)
    hasMoved.set(this._hasMoved)
    this._hasMoved = hasMoved
  }

  private _remove(nodeId: NodeId): void {
    if (nodeId >= this._hasMoved.length)
      return
    this._grid.remove(nodeId)
    this.shapes.forget(nodeId)
    this._hasMoved[nodeId] = 0
    this._endContacts(nodeId)
  }

  private _endContacts(nodeId: NodeId): void {
    for (const pair of this._contacts[nodeId] ?? []) {
      if (pair.isEnded)
        continue
      pair.isEnded = true
      this._broken.push(pair)
    }
  }

  private _forget(nodeId: NodeId): void {
    const contacts = this._contacts[nodeId]
    if (!contacts)
      return
    this._endContacts(nodeId)
    for (const pair of contacts)
      pair.forget(this._engine, nodeId)
    // Its ID can be given to another node.
    this._contacts[nodeId] = undefined
  }

  private _detachEnded(): void {
    for (const pair of this.ended) {
      if (!pair.isADestroyed)
        this._detach(pair.a, pair)
      if (!pair.isBDestroyed)
        this._detach(pair.b, pair)
    }
    this.started.length = 0
    this.ended = this._broken
    this._broken = []
  }

  private _detach(nodeId: NodeId, pair: ContactPair): void {
    const contacts = this._contacts[nodeId]
    const index = contacts?.indexOf(pair) ?? -1
    if (index === -1)
      return
    const last = contacts!.pop()!
    if (index < contacts!.length)
      contacts![index] = last
  }
}
