import type { Engine, NodeId } from '@ineka/engine'
import type { Placement } from './transform3d'
import { getTransformParent, NO_NODE, Transform } from '@ineka/engine'
import * as THREE from 'three'
import { Model } from './model'
import { getMatrixIn, getPlacement, placeLikeNode } from './transform3d'

/** What the plugin has shown for a node. */
interface Shown {
  readonly object: THREE.Object3D
  /** What it was added to. Another parent means that the game has moved it. */
  parent: THREE.Object3D | null
}

const matrix = new THREE.Matrix4()

/** Keeps the objects of `Model` in the scene, nested and placed like their nodes. */
export class Models {
  /** The nodes that are drawn with an object of their own. */
  public readonly nodes = new Map<THREE.Object3D, NodeId>()
  private readonly _shown = new Map<NodeId, Shown>()

  private readonly _placement: Placement

  constructor(private readonly _engine: Engine, private readonly _scene: THREE.Object3D) {
    this._placement = getPlacement(_engine)
    const model = _engine.get(Model)
    model.onRemove((nodeId) => {
      const object = model.data.object[nodeId]
      this._release(nodeId)
      object?.removeFromParent()
      if (object && model.data.dispose[nodeId])
        this._dispose(object)
    })
  }

  public update(): void {
    const engine = this._engine
    const { data, activeNodes, activeNodeCount } = engine.get(Model)
    for (let i = 0; i < activeNodeCount; i++) {
      const nodeId = activeNodes[i]
      const object = data.object[nodeId]
      let shown = this._shown.get(nodeId)
      if (shown && shown.object !== object) {
        this._release(nodeId)
        shown = undefined
      }
      if (!object)
        continue
      if (!shown) {
        shown = { object, parent: null }
        this._shown.set(nodeId, shown)
        this.nodes.set(object, nodeId)
      }

      let host = NO_NODE
      if (!object.parent || object.parent === shown.parent) {
        host = this._findHost(nodeId)
        const parent = host === NO_NODE ? this._scene : data.object[host]!
        if (object.parent !== parent)
          parent.add(object)
        shown.parent = parent
      }

      if (!engine.has(nodeId, Transform))
        continue
      if (getTransformParent(engine, nodeId) === host)
        placeLikeNode(this._placement, nodeId, object)
      // There are nodes without an object in between.
      else
        getMatrixIn(engine, nodeId, host, matrix).decompose(object.position, object.quaternion, object.scale)
    }
  }

  /** Calls a function for what the object of a node draws, without the objects of its children. */
  public forEachDrawn(object: THREE.Object3D, callback: (part: THREE.Object3D) => void): void {
    if (!object.visible)
      return
    callback(object)
    for (const child of object.children) {
      if (!this.nodes.has(child))
        this.forEachDrawn(child, callback)
    }
  }

  /** Takes everything out of the scene. The objects stay in their nodes. */
  public destroy(): void {
    for (const nodeId of [...this._shown.keys()])
      this._release(nodeId)
  }

  /** The closest ancestor that has an object. */
  private _findHost(nodeId: NodeId): NodeId {
    const { parent } = this._engine.graph
    const { object } = this._engine.get(Model).data
    let ancestor = parent[nodeId]
    while (ancestor !== NO_NODE && !object[ancestor])
      ancestor = parent[ancestor]
    return ancestor
  }

  /** Forgets the object of a node, and takes it from where the plugin has put it. */
  private _release(nodeId: NodeId): void {
    const shown = this._shown.get(nodeId)
    if (!shown)
      return
    const { object, parent } = shown
    this._shown.delete(nodeId)
    this.nodes.delete(object)
    if (object.parent === parent)
      object.removeFromParent()
  }

  /** Frees an object, but not the ones of other nodes that are in it until the next frame. */
  private _dispose(object: THREE.Object3D): void {
    const { geometry, material, skeleton } = object as Partial<THREE.SkinnedMesh>
    geometry?.dispose()
    for (const each of material ? [material].flat() : [])
      each.dispose()
    skeleton?.dispose()
    if (object instanceof THREE.InstancedMesh || object instanceof THREE.BatchedMesh)
      object.dispose()
    for (const child of object.children) {
      if (!this.nodes.has(child))
        this._dispose(child)
    }
  }
}
