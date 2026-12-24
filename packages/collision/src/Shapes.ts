import type { Engine, NodeId, TraitInstance } from '@ineka/engine'
import type { Depths } from './narrow'
import { NO_NODE, Transform } from '@ineka/engine'
import { Collider } from './Collider'
import { createDepths } from './narrow'

/** The number of values that decide where a shape is. */
const INPUTS = 13

/** Shapes in world space, one array per value, indexed by node ID. */
export class Shapes {
  /** The center. */
  public x!: Float64Array
  public y!: Float64Array
  /** Half of the size of a box, before its rotation. The radius, for a circle. */
  public halfWidth!: Float64Array
  public halfHeight!: Float64Array
  /** 0 for a box. */
  public radius!: Float64Array
  public cos!: Float64Array
  public sin!: Float64Array
  /** Half of the size of the upright box around the shape. */
  public boundsX!: Float64Array
  public boundsY!: Float64Array

  /** How deep they go in each other. */
  public readonly depths: Depths

  /** An index that no node uses, for the shape of a query. */
  public scratch: number = 0

  /** What each shape was computed from. */
  private _inputs!: Float64Array
  private readonly _next = new Float64Array(INPUTS)
  private readonly _chain: NodeId[] = []
  private readonly _transform: TraitInstance<typeof Transform.schema>
  private readonly _collider: TraitInstance<typeof Collider.schema>

  constructor(private readonly _engine: Engine, public readonly unitsPerMeter: number = 100) {
    this.depths = createDepths(unitsPerMeter)
    this._transform = _engine.get(Transform)
    this._collider = _engine.get(Collider)
    this.resize()
  }

  /** Follows the size of the graph. */
  public resize(): void {
    const capacity = this._engine.graph.maxNodes
    if (this.x && this.scratch === capacity)
      return
    this.scratch = capacity
    for (const key of ['x', 'y', 'halfWidth', 'halfHeight', 'radius', 'cos', 'sin', 'boundsX', 'boundsY'] as const) {
      const previous = this[key]
      this[key] = new Float64Array(capacity + 1)
      if (previous)
        this[key].set(previous)
    }
    const inputs = new Float64Array(capacity * INPUTS).fill(Number.NaN)
    if (this._inputs)
      inputs.set(this._inputs)
    this._inputs = inputs
  }

  /** Reads where a node is from its last computed world transform. Returns whether its shape has changed. */
  public read(nodeId: NodeId): boolean {
    const { data } = this._transform
    return this._update(nodeId, data.worldX[nodeId], data.worldY[nodeId], data.worldRotation[nodeId], data.worldScaleX[nodeId], data.worldScaleY[nodeId])
  }

  /**
   * Same as `read`, but from the local transforms: right for a node that has just been created or moved.
   * The result is the one of the engine, which adds up rotations and multiplies scales.
   */
  public readLocal(nodeId: NodeId): boolean {
    const transform = this._transform
    const { data } = transform
    const { parent } = this._engine.graph
    const chain = this._chain
    chain.length = 0
    for (let current = nodeId; current !== NO_NODE; current = parent[current]) {
      if (transform.hasNode(current))
        chain.push(current)
    }

    let [x, y, rotation, scaleX, scaleY] = [0, 0, 0, 1, 1]
    for (let i = chain.length - 1; i >= 0; i--) {
      const id = chain[i]
      const cos = Math.cos(rotation)
      const sin = Math.sin(rotation)
      const localX = data.x[id] * scaleX
      const localY = data.y[id] * scaleY
      x = Math.fround(x + localX * cos - localY * sin)
      y = Math.fround(y + localX * sin + localY * cos)
      rotation = Math.fround(rotation + data.rotation[id])
      scaleX = Math.fround(scaleX * data.scaleX[id])
      scaleY = Math.fround(scaleY * data.scaleY[id])
    }
    return this._update(nodeId, x, y, rotation, scaleX, scaleY)
  }

  /** Forgets a node, so that the next one with its ID starts from nothing. */
  public forget(nodeId: NodeId): void {
    this._inputs[nodeId * INPUTS] = Number.NaN
  }

  /** Sets the shape at an index. */
  public set(index: number, x: number, y: number, halfWidth: number, halfHeight: number, radius: number, rotation: number): void {
    const cos = rotation === 0 ? 1 : Math.cos(rotation)
    const sin = rotation === 0 ? 0 : Math.sin(rotation)
    this.x[index] = x
    this.y[index] = y
    this.radius[index] = radius
    this.cos[index] = cos
    this.sin[index] = sin
    if (radius > 0) {
      this.halfWidth[index] = this.halfHeight[index] = this.boundsX[index] = this.boundsY[index] = radius
      return
    }
    this.halfWidth[index] = halfWidth
    this.halfHeight[index] = halfHeight
    this.boundsX[index] = Math.abs(cos) * halfWidth + Math.abs(sin) * halfHeight
    this.boundsY[index] = Math.abs(sin) * halfWidth + Math.abs(cos) * halfHeight
  }

  private _update(nodeId: NodeId, worldX: number, worldY: number, rotation: number, scaleX: number, scaleY: number): boolean {
    const { width, height, radius, offsetX, offsetY, layer, mask, isSensor } = this._collider.data
    const next = this._next
    next[0] = worldX
    next[1] = worldY
    next[2] = rotation
    next[3] = scaleX
    next[4] = scaleY
    next[5] = width[nodeId]
    next[6] = height[nodeId]
    next[7] = radius[nodeId]
    next[8] = offsetX[nodeId]
    next[9] = offsetY[nodeId]
    next[10] = layer[nodeId]
    next[11] = mask[nodeId]
    next[12] = isSensor[nodeId]

    const inputs = this._inputs
    const start = nodeId * INPUTS
    let isSame = true
    for (let i = 0; i < INPUTS; i++) {
      if (inputs[start + i] !== next[i]) {
        inputs[start + i] = next[i]
        isSame = false
      }
    }
    if (isSame)
      return false

    const x = next[8] * scaleX
    const y = next[9] * scaleY
    const cos = Math.cos(rotation)
    const sin = Math.sin(rotation)
    this.set(
      nodeId,
      worldX + x * cos - y * sin,
      worldY + x * sin + y * cos,
      Math.abs(next[5] * scaleX) / 2,
      Math.abs(next[6] * scaleY) / 2,
      // An ellipse is not supported: the circle around it is.
      next[7] > 0 ? next[7] * Math.max(Math.abs(scaleX), Math.abs(scaleY)) : 0,
      rotation,
    )
    return true
  }
}
