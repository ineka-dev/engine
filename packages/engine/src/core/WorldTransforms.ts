import type { NodeId } from '../types/node'
import type { Engine } from './Engine'
import type { TraitInstance } from './Trait'
import { Transform } from '../traits/Transform'
import { NO_NODE } from '../types/node'

/** Computes world transforms from local ones, parents first. */
export class WorldTransforms {
  /** The last run in which each node was computed. */
  private _computedAt = new Uint32Array(0)
  private _run = 0
  private readonly _pending: NodeId[] = []

  constructor(private readonly _engine: Engine) {}

  public update(): void {
    const { graph } = this._engine
    const transform = this._engine.get(Transform)
    const parent = graph.parent

    if (this._computedAt.length < graph.maxNodes) {
      this._computedAt = new Uint32Array(graph.maxNodes)
      this._run = 0
    }
    const run = ++this._run
    const [computedAt, pending] = [this._computedAt, this._pending]

    for (let i = 0; i < transform.activeNodeCount; i++) {
      // A parent has to be computed before its children: go up to the first one that is done...
      let nodeId = transform.activeNodes[i]
      while (nodeId !== NO_NODE && computedAt[nodeId] !== run) {
        if (transform.hasNode(nodeId)) {
          computedAt[nodeId] = run
          pending.push(nodeId)
        }
        nodeId = parent[nodeId]
      }

      // ...then come back down.
      while (pending.length > 0)
        computeWorldTransform(transform, parent, pending.pop()!)
    }
  }
}

function computeWorldTransform(transform: TraitInstance<typeof Transform.schema>, parent: Int32Array, nodeId: NodeId): void {
  const { data } = transform
  let parentId = parent[nodeId]
  while (parentId !== NO_NODE && !transform.hasNode(parentId))
    parentId = parent[parentId]

  if (parentId === NO_NODE) {
    data.worldX[nodeId] = data.x[nodeId]
    data.worldY[nodeId] = data.y[nodeId]
    data.worldRotation[nodeId] = data.rotation[nodeId]
    data.worldScaleX[nodeId] = data.scaleX[nodeId]
    data.worldScaleY[nodeId] = data.scaleY[nodeId]
    return
  }

  const rotation = data.worldRotation[parentId]
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  const x = data.x[nodeId] * data.worldScaleX[parentId]
  const y = data.y[nodeId] * data.worldScaleY[parentId]

  data.worldX[nodeId] = data.worldX[parentId] + x * cos - y * sin
  data.worldY[nodeId] = data.worldY[parentId] + x * sin + y * cos
  data.worldRotation[nodeId] = rotation + data.rotation[nodeId]
  data.worldScaleX[nodeId] = data.worldScaleX[parentId] * data.scaleX[nodeId]
  data.worldScaleY[nodeId] = data.worldScaleY[parentId] * data.scaleY[nodeId]
}
