import type { Engine, NodeId } from '@ineka/engine'
import type { Drawing } from './drawing'
import { getTransformParent, NO_NODE, Transform, worldToLocal } from '@ineka/engine'
import * as PIXI from 'pixi.js'
import { Animations } from './animation'
import { Display } from './display'
import { Render } from './render'
import { shapeDrawing } from './shape'
import { createSpriteDrawing } from './sprite'
import { textDrawing } from './text'

const stages = new WeakMap<Engine, Stage>()

/** The PixiJS objects made from the data of one trait. */
interface DrawingLayer {
  readonly drawing: Drawing
  readonly items: Map<NodeId, { object: PIXI.Container, fields: unknown[] }>
}

/** Where the plugin has put a container. */
interface Placement {
  /** The last frame in which it was placed. */
  frame: number
  /** What it was added to. Another parent means that the game has moved it. */
  parent: PIXI.Container | null
  /** When it was added: what comes last is drawn on top. */
  order: number
  /** The node whose container holds it, or `NO_NODE` for the world or the overlay. */
  host: NodeId
  z: number
  isFixed: boolean
}

/** What is drawn: keeps the PixiJS objects like the nodes and their traits. */
export class Stage {
  /** What the camera shows. */
  public readonly world = new PIXI.Container({ label: 'world' })
  /** What stays fixed on screen. */
  public readonly overlay = new PIXI.Container({ label: 'overlay' })
  public readonly animations: Animations

  /** What is drawn first is under the rest. */
  private readonly _layers: readonly DrawingLayer[]
  /** The containers made by the plugin. */
  private readonly _owned = new Set<PIXI.Container>()
  private readonly _placements = new WeakMap<PIXI.Container, Placement>()
  /** The nodes that have something new to draw since the last frame, oldest first. */
  private readonly _new = new Set<NodeId>()
  private _frame = 0
  private _nextOrder = 1

  constructor(private readonly _engine: Engine, stage: PIXI.Container) {
    stage.addChild(this.world, this.overlay)
    this.animations = new Animations(_engine)
    this._layers = [shapeDrawing, createSpriteDrawing(_engine, this.animations), textDrawing]
      .map(drawing => ({ drawing, items: new Map() }))

    const drawnTraits = [Render, Display, ...this._layers.map(({ drawing }) => drawing.trait)]
    for (const trait of drawnTraits)
      _engine.get(trait).onAdd(nodeId => this._new.add(nodeId))
    const transform = _engine.get(Transform)
    // Its number can go to another node before the next frame.
    transform.onRemove(nodeId => void this._new.delete(nodeId))
    // The nodes that were there before the plugin.
    for (const nodeId of transform.activeNodes.subarray(0, transform.activeNodeCount)) {
      if (drawnTraits.some(trait => _engine.has(nodeId, trait)))
        this._new.add(nodeId)
    }

    _engine.get(Render).onRemove((nodeId) => {
      const container = _engine.get(Render).data.container[nodeId]
      if (!container)
        return
      this._owned.delete(container)
      if (!container.destroyed)
        container.destroy()
    })
    _engine.get(Display).onRemove((nodeId) => {
      const container = this._getContainer(nodeId)
      if (!container)
        return
      container.alpha = 1
      container.visible = true
      this._release(nodeId)
    })
    for (const { drawing, items } of this._layers) {
      _engine.get(drawing.trait).onRemove((nodeId) => {
        const item = items.get(nodeId)
        items.delete(nodeId)
        if (item && !item.object.destroyed)
          item.object.destroy()
        this._release(nodeId)
      })
    }
    stages.set(_engine, this)
  }

  /** Brings the objects up to date with the data. */
  public update(): void {
    this._frame++
    this._addNew()
    this._updateLayers()
    this._updateDisplays()

    // Not a query: the containers that were just made have to be there too.
    const { activeNodes, activeNodeCount, data } = this._engine.get(Render)
    for (let i = 0; i < activeNodeCount; i++) {
      if (data.container[activeNodes[i]])
        this._place(activeNodes[i])
    }
  }

  /** Makes the container of a node right away, when it is going to have one. */
  public prepare(nodeId: NodeId): void {
    if (this._isDrawn(nodeId))
      this._ensureContainer(nodeId)
  }

  /** Whether the plugin has made a container. The others come from the game. */
  public isOwned(container: PIXI.Container): boolean {
    return this._owned.has(container)
  }

  /** What the traits of a node draw, without its children. */
  public getObjects(nodeId: NodeId): PIXI.Container[] {
    const objects: PIXI.Container[] = []
    for (const { items } of this._layers) {
      const item = items.get(nodeId)
      if (item?.object.visible)
        objects.push(item.object)
    }
    return objects
  }

  /** Removes everything from the stage. What the game has made is not destroyed: it belongs to its nodes. */
  public destroy(): void {
    stages.delete(this._engine)
    const render = this._engine.get(Render)
    for (const nodeId of render.activeNodes.slice(0, render.activeNodeCount)) {
      const container = render.data.container[nodeId]
      if (!container || container.destroyed)
        continue
      if (this._owned.has(container))
        render.removeNode(nodeId)
      else if (container.parent === this._placements.get(container)?.parent)
        container.removeFromParent()
    }
    for (const { items } of this._layers) {
      for (const { object } of items.values()) {
        if (!object.destroyed)
          object.destroy()
      }
    }
    this.world.destroy()
    this.overlay.destroy()
  }

  private _getContainer(nodeId: NodeId): PIXI.Container | null {
    return this._engine.has(nodeId, Render) ? this._engine.get(Render).data.container[nodeId] : null
  }

  private _isDrawn(nodeId: NodeId): boolean {
    return this._engine.has(nodeId, Display) || this._layers.some(({ drawing }) => this._engine.has(nodeId, drawing.trait))
  }

  private _ensureContainer(nodeId: NodeId): PIXI.Container | null {
    const existing = this._getContainer(nodeId)
    if (existing)
      return existing
    if (!this._engine.has(nodeId, Transform))
      return null

    const container = new PIXI.Container()
    this._owned.add(container)
    const render = this._engine.get(Render)
    if (render.hasNode(nodeId))
      render.data.container[nodeId] = container
    else
      render.addNode(nodeId, { container })
    return container
  }

  /** Removes the container of a node that has nothing to put in it anymore. */
  private _release(nodeId: NodeId): void {
    const container = this._getContainer(nodeId)
    if (container && this._owned.has(container) && !this._isDrawn(nodeId))
      this._engine.get(Render).removeNode(nodeId)
  }

  /**
   * Puts the new nodes on the stage in the order they were created, so that the last one is on top.
   * The traits are updated one after the other: without this, all the texts would cover all the shapes.
   */
  private _addNew(): void {
    if (this._new.size === 0)
      return
    // All of them before the first one is placed: a parent can be younger than its child.
    const nodes = [...this._new]
    this._new.clear()
    for (const nodeId of nodes) {
      if (this._isDrawn(nodeId))
        this._ensureContainer(nodeId)
    }
    this._new.clear()
    for (const nodeId of nodes) {
      if (this._getContainer(nodeId))
        this._place(nodeId)
    }
  }

  private _updateLayers(): void {
    this._layers.forEach(({ drawing, items }, index) => {
      const { data, activeNodes, activeNodeCount } = this._engine.get(drawing.trait)
      const columns = drawing.trait.columns.map(({ key }) => data[key] as ArrayLike<unknown>)

      for (let i = 0; i < activeNodeCount; i++) {
        const nodeId = activeNodes[i]
        const container = this._ensureContainer(nodeId)
        if (!container)
          continue

        let item = items.get(nodeId)
        if (!item) {
          item = { object: drawing.create(), fields: [] }
          // Just under the children of the node, which start at 0, and over what is behind it.
          item.object.zIndex = (index - this._layers.length) / 1000
          items.set(nodeId, item)
          if (!container.allowChildren)
            console.warn(`Node ${nodeId} has both a ${drawing.trait.name} and a PixiJS object that cannot hold it: put the object in a PIXI.Container, or on a child node`)
        }
        if (item.object.parent !== container && container.allowChildren)
          container.addChild(item.object)

        const { object, fields } = item
        let hasChanged = false
        for (let column = 0; column < columns.length; column++) {
          const value = columns[column][nodeId]
          if (fields[column] !== value) {
            fields[column] = value
            hasChanged = true
          }
        }
        if (hasChanged)
          drawing.update(object, data, nodeId)
        drawing.refresh?.(object, data, nodeId, hasChanged)
      }
    })
  }

  private _updateDisplays(): void {
    const { data, activeNodes, activeNodeCount } = this._engine.get(Display)
    for (let i = 0; i < activeNodeCount; i++) {
      const nodeId = activeNodes[i]
      const container = this._ensureContainer(nodeId)
      if (!container)
        continue
      container.alpha = data.alpha[nodeId]
      container.visible = data.visible[nodeId] === 1
    }
  }

  /**
   * Puts a container where its node is, after the ones of its ancestors.
   *
   * Containers are nested like their nodes. Sprites, graphics and texts cannot have children in
   * PixiJS: the containers of the children of their nodes are added next to them.
   */
  private _place(nodeId: NodeId): Placement {
    const engine = this._engine
    const { container: containers } = engine.get(Render).data
    const container = containers[nodeId]!
    let placement = this._placements.get(container)
    if (!placement) {
      placement = { frame: 0, parent: null, order: 0, host: NO_NODE, z: 0, isFixed: false }
      this._placements.set(container, placement)
    }
    if (placement.frame === this._frame)
      return placement
    placement.frame = this._frame

    const drawnParent = findDrawnAncestor(engine, nodeId)
    const parentPlacement = drawnParent === NO_NODE ? null : this._place(drawnParent)
    const display = engine.get(Display)
    const hasDisplay = display.hasNode(nodeId)

    // A fixed node leaves the world, and takes its children with it.
    const isFixedByItself = hasDisplay && display.data.fixed[nodeId] === 1 && !parentPlacement?.isFixed
    placement.isFixed = isFixedByItself || (parentPlacement?.isFixed ?? false)
    placement.host = !parentPlacement || isFixedByItself
      ? NO_NODE
      : containers[drawnParent]!.allowChildren ? drawnParent : parentPlacement.host

    // Next to its parent and not in it: it needs at least the same z to stay over it.
    const isBesideParent = parentPlacement !== null && !isFixedByItself && placement.host !== drawnParent
    const z = (hasDisplay ? display.data.z[nodeId] : 0) + (isBesideParent ? parentPlacement.z : 0)
    // The z-index is left to the game until something sets another one.
    if (z !== placement.z)
      container.zIndex = placement.z = z

    let host = NO_NODE
    if (!container.parent || container.parent === placement.parent) {
      host = placement.host
      const target = host !== NO_NODE ? containers[host]! : placement.isFixed ? this.overlay : this.world
      // What was added last is drawn on top: a child has to come after its parent.
      const isUnderParent = isBesideParent && placement.order < parentPlacement.order
      if (container.parent !== target || isUnderParent) {
        target.addChild(container)
        // PixiJS does not do it for a container that is already there.
        target.sortDirty ||= target.sortableChildren
        placement.parent = target
        placement.order = this._nextOrder++
      }
    }

    const transform = engine.get(Transform)
    if (!transform.hasNode(nodeId))
      return placement
    if (getTransformParent(engine, nodeId) === host) {
      const { data } = transform
      container.position.set(data.x[nodeId], data.y[nodeId])
      container.rotation = data.rotation[nodeId]
      container.scale.set(data.scaleX[nodeId], data.scaleY[nodeId])
    }
    else {
      placeRelativeTo(engine, container, nodeId, host)
    }
    return placement
  }
}

export function getStage(engine: Engine): Stage | undefined {
  return stages.get(engine)
}

/**
 * Gets the PixiJS object of a node, for what the traits do not cover: filters, masks, blend modes.
 * It is null when the node draws nothing.
 *
 * For a node with a `Sprite`, a `Shape`, a `Text` or a `Display`, it is the container that holds
 * them and the ones of its children. The plugin sets its position, rotation and scale, and with
 * `Display` its alpha, visibility and z-index: the rest is yours.
 *
 * @example
 * ```ts
 * getContainer(engine, ghost)!.filters = [new PIXI.BlurFilter()]
 * ```
 */
export function getContainer(engine: Engine, nodeId: NodeId): PIXI.Container | null {
  getStage(engine)?.prepare(nodeId)
  return engine.has(nodeId, Render) ? engine.get(Render).data.container[nodeId] : null
}

function findDrawnAncestor(engine: Engine, nodeId: NodeId): NodeId {
  const { container: containers } = engine.get(Render).data
  const { parent } = engine.graph
  let ancestor = parent[nodeId]
  while (ancestor !== NO_NODE && !containers[ancestor])
    ancestor = parent[ancestor]
  return ancestor
}

/** Places a container when it is not directly in the one of the node it moves with. */
function placeRelativeTo(engine: Engine, container: PIXI.Container, nodeId: NodeId, host: NodeId): void {
  const { data } = engine.get(Transform)
  if (host === NO_NODE) {
    container.position.set(data.worldX[nodeId], data.worldY[nodeId])
    container.rotation = data.worldRotation[nodeId]
    container.scale.set(data.worldScaleX[nodeId], data.worldScaleY[nodeId])
    return
  }
  const position = worldToLocal(engine, host, data.worldX[nodeId], data.worldY[nodeId])
  container.position.set(position.x, position.y)
  container.rotation = data.worldRotation[nodeId] - data.worldRotation[host]
  container.scale.set(
    data.worldScaleX[nodeId] / (data.worldScaleX[host] || 1),
    data.worldScaleY[nodeId] / (data.worldScaleY[host] || 1),
  )
}
