import type { Bounds, CameraView, DrawTrace, Engine, EngineView, NodeId, Point } from '@ineka/engine'
import type { InstancePools } from './instances'
import type { WorldMatrices } from './matrices'
import type { Models } from './models'
import type { ThreeContext } from './plugin'
import type { InstancePool } from './pool'
import type { DrawTracer } from './trace'
import { NO_NODE } from '@ineka/engine'
import * as THREE from 'three'
import { Instance } from './instances'
import { Model } from './model'
import { getWorldMatrix } from './transform3d'

/** What was found under a point of the view. */
export interface Hit {
  node: NodeId
  /** Where it was hit, in the world of the game. */
  x: number
  y: number
  /** How far above the ground it was hit. */
  height: number
  /** How far it is from the camera. */
  distance: number
}

export interface PickOptions {
  /** Leaves out the nodes for which it returns false: what is behind them can then be found. */
  where?: (nodeId: NodeId) => boolean
}

/** Where the camera was before `setCamera`, to move it from there and to put it back. */
interface CameraRest {
  readonly camera: THREE.Camera
  readonly position: THREE.Vector3
  readonly quaternion: THREE.Quaternion
  readonly zoom: number
  /** The point of the ground that it looked at. */
  readonly target: Point
}

const point = new THREE.Vector3()
const coords = new THREE.Vector2()
const matrix = new THREE.Matrix4()
const box = new THREE.Box3()
const turn = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
/** For each corner of a box, whether it is at the end of x, y and z. */
const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1, i & 2, i & 4])

/** How the world is shown, for the other packages: the ground of the game is at the height 0. */
export class ThreeView implements EngineView {
  /** In perspective, what is in view has no fixed size: the bounds of a camera hold the point it looks at. */
  public readonly visibleSize = { width: 0, height: 0 }
  public width = 0
  public height = 0

  private _camera: CameraView | null = null
  private _rest: CameraRest | null = null
  private readonly _raycaster = new THREE.Raycaster()
  /** Stands for each copy of an instanced mesh. */
  private readonly _copy = new THREE.Mesh()

  constructor(
    private readonly _engine: Engine,
    private readonly _three: ThreeContext,
    private readonly _models: Models,
    private readonly _pools: InstancePools,
    private readonly _matrices: WorldMatrices,
    private readonly _tracer: DrawTracer,
  ) {
    this._copy.matrixAutoUpdate = false
  }

  public get canvas(): HTMLCanvasElement { return this._three.renderer.domElement }

  // Properties and not methods, so that they can be taken out of the view.
  public worldToView = (x: number, y: number, height = 0): Point => {
    this._updateCamera()
    return this._project(point.set(x, height, y).applyMatrix4(this._three.camera.matrixWorldInverse))
  }

  public viewToWorld = (x: number, y: number, height = 0): Point => {
    this._aim(x, y)
    const { origin, direction } = this._raycaster.ray
    const { camera } = this._three
    const far = (camera as Partial<THREE.PerspectiveCamera>).far ?? 1000
    let distance = (height - origin.y) / direction.y
    // Above the horizon, or almost there: a point as far as the camera can see.
    if (!(distance >= 0 || (camera instanceof THREE.OrthographicCamera && Number.isFinite(distance))) || distance > far)
      distance = far
    return { x: origin.x + direction.x * distance, y: origin.z + direction.z * distance }
  }

  public getBounds = (nodeId: NodeId): Bounds | null => {
    const object = this._engine.has(nodeId, Model) ? this._engine.get(Model).data.object[nodeId] : null
    const pool = this._getPool(nodeId)
    const area = new ViewArea()
    if (object && this._models.nodes.get(object) === nodeId && this._isShown(object)) {
      this._updateCamera()
      this._models.forEachDrawn(object, (part) => {
        const { geometry } = part as Partial<THREE.Mesh>
        if (geometry)
          this._addBox(area, geometry, part.matrixWorld)
      })
    }
    const mesh = pool?.getMesh(nodeId)
    if (mesh && this._isShown(pool!.mesh)) {
      this._updateCamera()
      this._addBox(area, mesh.geometry, this._readMatrix(nodeId).premultiply(pool!.mesh.matrixWorld))
    }
    return area.toBounds()
  }

  public getHeight = (nodeId: NodeId): number => {
    // The instances already have a matrix.
    const { elements } = this._matrices.isComputed(nodeId) ? this._readMatrix(nodeId) : getWorldMatrix(this._engine, nodeId, matrix)
    return elements[13]
  }

  public pick = (x: number, y: number): NodeId => this.findHit(x, y)?.node ?? NO_NODE

  public findHit(x: number, y: number, { where }: PickOptions = {}): Hit | null {
    this._aim(x, y)
    const raycaster = this._raycaster
    const { layers } = this._three.camera
    raycaster.layers.mask = layers.mask
    let closest: THREE.Intersection | null = null
    let node = NO_NODE
    const hits: THREE.Intersection[] = []
    const keepClosest = (nodeId: NodeId): void => {
      for (const hit of hits) {
        if (!closest || hit.distance < closest.distance)
          [closest, node] = [hit, nodeId]
      }
      hits.length = 0
    }

    for (const [object, nodeId] of this._models.nodes) {
      if ((where && !where(nodeId)) || !this._isShown(object))
        continue
      this._models.forEachDrawn(object, (part) => {
        if (part.layers.test(raycaster.layers))
          part.raycast(raycaster, hits)
      })
      keepClosest(nodeId)
    }

    const copy = this._copy
    for (const pool of this._pools.byName.values()) {
      const { mesh, nodes, count } = pool
      if (!mesh.layers.test(raycaster.layers) || !this._isShown(mesh))
        continue
      for (let i = 0; i < count; i++) {
        const drawn = pool.getMesh(nodes[i])
        // It can be destroyed since the last frame.
        if (!drawn || !this._engine.has(nodes[i], Instance) || (where && !where(nodes[i])))
          continue
        copy.geometry = drawn.geometry
        copy.material = drawn.material
        copy.matrixWorld.multiplyMatrices(mesh.matrixWorld, this._readMatrix(nodes[i]))
        copy.raycast(raycaster, hits)
        keepClosest(nodes[i])
      }
    }
    // TypeScript does not see that the function above has changed it.
    const hit = closest as THREE.Intersection | null
    return hit && { node, x: hit.point.x, y: hit.point.z, height: hit.point.y, distance: hit.distance }
  }

  /**
   * Moves the camera of the game as if it was held above the ground, at the distance and with the
   * angle that the game gave it: it then looks at the given position.
   */
  public setCamera = (camera: CameraView | null): void => {
    this._camera = camera && { x: camera.x, y: camera.y, zoom: camera.zoom, rotation: camera.rotation }
    this.applyCamera()
  }

  public traceDraws = (): DrawTrace => this._tracer.start()

  /** Called for each frame too: the game can use another camera. */
  public applyCamera(): void {
    const { camera } = this._three
    if (this._rest && (!this._camera || this._rest.camera !== camera)) {
      const { camera: previous, position, quaternion, zoom } = this._rest
      this._rest = null
      previous.position.copy(position)
      previous.quaternion.copy(quaternion)
      setZoom(previous, zoom)
    }
    if (!this._camera)
      return
    this._rest ??= {
      camera,
      position: camera.position.clone(),
      quaternion: camera.quaternion.clone(),
      zoom: getZoom(camera),
      target: this.viewToWorld(this.width / 2, this.height / 2),
    }

    const { x, y, zoom, rotation } = this._camera
    const { position, quaternion, target } = this._rest
    const isFlat = camera instanceof THREE.OrthographicCamera
    turn.setFromAxisAngle(UP, -rotation)
    camera.position.set(position.x - target.x, position.y, position.z - target.y).applyQuaternion(turn)
    // Without perspective, coming closer does not make things bigger.
    if (isFlat)
      setZoom(camera, this._rest.zoom * zoom)
    else
      camera.position.divideScalar(zoom)
    camera.position.x += x
    camera.position.z += y
    camera.quaternion.copy(quaternion).premultiply(turn)
  }

  /** What draws a node, when it was there in the last frame. */
  private _getPool(nodeId: NodeId): InstancePool | null {
    if (!this._engine.has(nodeId, Instance) || !this._matrices.isComputed(nodeId))
      return null
    const { mesh, visible } = this._engine.get(Instance).data
    return visible[nodeId] ? this._pools.byName.get(mesh[nodeId]) ?? null : null
  }

  private _readMatrix(nodeId: NodeId): THREE.Matrix4 {
    return matrix.fromArray(this._matrices.values, nodeId * 16)
  }

  private _updateCamera(): void {
    this._three.camera.updateWorldMatrix(true, false)
  }

  private _aim(x: number, y: number): void {
    this._updateCamera()
    this._raycaster.setFromCamera(coords.set(x / (this.width || 1) * 2 - 1, 1 - y / (this.height || 1) * 2), this._three.camera)
  }

  /** From the space of the camera to the view. What is behind the camera is brought just before it. */
  private _project(position: THREE.Vector3): Point {
    const { camera } = this._three
    if (camera instanceof THREE.PerspectiveCamera)
      position.z = Math.min(position.z, -camera.near)
    position.applyMatrix4(camera.projectionMatrix)
    return { x: (position.x + 1) / 2 * this.width, y: (1 - position.y) / 2 * this.height }
  }

  private _addBox(area: ViewArea, geometry: THREE.BufferGeometry, world: THREE.Matrix4): void {
    if (!geometry.boundingBox)
      geometry.computeBoundingBox()
    if (!geometry.boundingBox || geometry.boundingBox.isEmpty())
      return
    box.copy(geometry.boundingBox)
    const { camera } = this._three
    const near = camera instanceof THREE.PerspectiveCamera ? -camera.near : Number.POSITIVE_INFINITY
    const corners = CORNERS.map(([x, y, z]) => new THREE.Vector3(x ? box.max.x : box.min.x, y ? box.max.y : box.min.y, z ? box.max.z : box.min.z)
      .applyMatrix4(world)
      .applyMatrix4(camera.matrixWorldInverse))
    if (corners.every(({ z }) => z > near))
      return
    for (const corner of corners) {
      const { x, y } = this._project(corner)
      area.add(x, y)
    }
  }

  /** Whether it is in the scene, and not hidden by itself or by what holds it. */
  private _isShown(object: THREE.Object3D): boolean {
    let current: THREE.Object3D | null = object
    while (current?.visible) {
      if (current === this._three.scene)
        return true
      current = current.parent
    }
    return false
  }
}

/** The smallest rectangle around some points. */
class ViewArea {
  private _minX = Number.POSITIVE_INFINITY
  private _minY = Number.POSITIVE_INFINITY
  private _maxX = Number.NEGATIVE_INFINITY
  private _maxY = Number.NEGATIVE_INFINITY

  public add(x: number, y: number): void {
    this._minX = Math.min(this._minX, x)
    this._minY = Math.min(this._minY, y)
    this._maxX = Math.max(this._maxX, x)
    this._maxY = Math.max(this._maxY, y)
  }

  public toBounds(): Bounds | null {
    return this._minX > this._maxX
      ? null
      : { x: this._minX, y: this._minY, width: this._maxX - this._minX, height: this._maxY - this._minY }
  }
}

function getZoom(camera: THREE.Camera): number {
  return (camera as Partial<THREE.PerspectiveCamera>).zoom ?? 1
}

function setZoom(camera: THREE.Camera, zoom: number): void {
  const zoomable = camera as THREE.PerspectiveCamera
  if (zoomable.zoom === zoom || zoomable.zoom === undefined)
    return
  zoomable.zoom = zoom
  zoomable.updateProjectionMatrix()
}

const views = new WeakMap<Engine, ThreeView>()

export function setThreeView(engine: Engine, view: ThreeView | null): void {
  if (view)
    views.set(engine, view)
  else
    views.delete(engine)
}

/**
 * Finds the closest node that is drawn under a point of the view, with a `Model` or an `Instance`.
 * It looks at the triangles, as they were in the last frame, and not at what a shader does with them.
 *
 * What is in the scene without a node does not hide the nodes behind it.
 *
 * @example
 * ```ts
 * const pointer = getPointer(engine)
 * const hit = pointer && pick(engine, pointer.view.x, pointer.view.y, { where: node => hasTrait(engine, node, Tower) })
 * if (hit && isPointerPressed(engine))
 *   selectTower(hit.node)
 * ```
 *
 * @returns The node and where it was hit, or null when there is none.
 */
export function pick(engine: Engine, viewX: number, viewY: number, options?: PickOptions): Hit | null {
  return views.get(engine)?.findHit(viewX, viewY, options) ?? null
}
