import type { Engine, TraitDefinition } from '@ineka/engine'
import type * as THREE from 'three'
import type { WorldMatrices } from './matrices'
import type { CopiesOptions } from './pool'
import { defineTrait, findSimilarName, Transform } from '@ineka/engine'
import { NodeColors } from './colors'
import { InstancePool } from './pool'

/**
 * Global Trait Definition for a node drawn as one of the many copies of a mesh, all in one draw call.
 * The mesh is made with {@link defineInstances}.
 *
 * @example
 * ```ts
 * createNode(engine, [Transform({ x: 3, y: 8 }), Instance({ mesh: 'creature', color: '#ff6f61' })])
 * ```
 */
export const Instance = defineTrait({
  /** The name given to `defineInstances`. */
  mesh: '',
  /**
   * Any CSS color, in `instanceColor`. It multiplies the one of the material: white changes nothing.
   * For a color that changes on each frame, use an attribute.
   */
  color: '#ffffff',
  visible: true,
}, {
  name: 'Instance',
  plugin: 'three',
  requires: [Transform],
  autoAdd: [Transform],
})

/** How the copies look up to a distance. */
export interface InstancesLevel {
  geometry: THREE.BufferGeometry
  /** For example a simpler one for what is far away. The one of the options when it is left out. */
  material?: THREE.Material | THREE.Material[]
  /**
   * The copies have this level up to this distance from the camera. Without it, there is no limit.
   * With one on the last level, what is farther is not drawn at all.
   *
   * A copy that comes back closer changes a little later, at 90 % of the distance: it does not go
   * back and forth when it stays around the limit.
   */
  until?: number
}

interface CommonInstancesOptions {
  material: THREE.Material | THREE.Material[]
  /**
   * How many copies there is room for at first. It grows when there are more, which takes a moment.
   * @default 256
   */
  capacity?: number
  /**
   * What the shader needs to know about each copy: the name of an attribute, and the trait and the
   * fields it is read from. With 1 to 4 fields, it is a `float`, a `vec2`, a `vec3` or a `vec4`.
   * A node without the trait gives 0.
   */
  attributes?: Record<string, readonly [trait: TraitDefinition<any>, ...fields: string[]]>
  /**
   * Leaves out the copies that the camera of the game does not see. Their shadow still falls into the
   * picture. Use `three.withCopies` for a pass that has another camera.
   *
   * The plugin looks at the bounding sphere of the geometry. When the shader moves the vertices out of
   * it, give the distance as `margin`.
   * @default false
   */
  cull?: boolean | { margin?: number }
  /**
   * Also gives the shader what each copy had in the last frame: `attribute mat4 instanceMatrixBefore`,
   * and one attribute for each of yours, such as `aPhaseBefore` for `aPhase`. A copy that was not there
   * gets what it has now.
   *
   * WebGL gives a shader 16 places for attributes, and the two matrices take 8.
   * @default false
   */
  before?: boolean
}

/** With one `geometry`, or with several `levels` from the closest to the farthest. */
export type InstancesOptions = CommonInstancesOptions & (
  | { geometry: THREE.BufferGeometry, levels?: undefined }
  | { geometry?: undefined, levels: readonly InstancesLevel[] }
)

/** All the instanced meshes of a game. They are there with or without the plugin, which draws them. */
export class InstancePools {
  public readonly byName = new Map<string, InstancePool>()
  /** Where the plugin puts them. */
  private _scene: THREE.Object3D | null = null
  private _frame = 1
  /** What the pass that is being drawn has asked for. */
  private _pass: CopiesOptions | null = null
  private readonly _colors = new NodeColors()
  private readonly _unknown = new Set<string>()

  constructor(private readonly _engine: Engine) {}

  public define(name: string, options: InstancesOptions): THREE.InstancedMesh {
    const pool = new InstancePool(this._engine, name, options)
    this.remove(name)
    this.byName.set(name, pool)
    this._scene?.add(pool.mesh)
    return pool.mesh
  }

  public remove(name: string): void {
    this.byName.get(name)?.destroy()
    this.byName.delete(name)
  }

  public setScene(scene: THREE.Object3D | null): void {
    for (const { mesh } of this.byName.values()) {
      if (scene && !mesh.parent)
        scene.add(mesh)
      else if (!scene && mesh.parent === this._scene)
        mesh.removeFromParent()
    }
    this._scene = scene
    // What was drawn before is not the last frame anymore.
    this._frame++
  }

  /** Whether a mesh needs the matrices of the last frame. */
  public get keepsLast(): boolean {
    for (const pool of this.byName.values()) {
      if (pool.keepsLast)
        return true
    }
    return false
  }

  /** The camera decides what is far, and what is out of view. */
  public update(matrices: WorldMatrices, camera: THREE.Camera): void {
    this._frame++
    for (const pool of this.byName.values())
      pool.begin()

    this._colors.begin(this._engine.graph.maxNodes)
    const { data, activeNodes, activeNodeCount } = this._engine.get(Instance)
    const { mesh: names, color, visible } = data
    let name: string | null = null
    let pool: InstancePool | undefined
    for (let i = 0; i < activeNodeCount; i++) {
      const nodeId = activeNodes[i]
      // Nodes of the same kind often follow each other.
      if (names[nodeId] !== name) {
        name = names[nodeId]
        pool = this.byName.get(name)
        if (!pool && name)
          this._warn(name)
      }
      if (pool && visible[nodeId]) {
        matrices.compute(nodeId)
        this._colors.update(nodeId, color[nodeId])
        pool.add(nodeId)
      }
    }

    camera.updateWorldMatrix(true, false)
    for (const pool of this.byName.values())
      pool.end(matrices, this._colors.values, camera, this._frame)
  }

  /** Draws something with other copies, or other levels, than the ones for the camera of the game. */
  public withCopies(options: CopiesOptions, draw: () => void): void {
    const outer = this._pass
    this._show(options)
    try {
      draw()
    }
    finally {
      this._show(outer)
    }
  }

  private _show(pass: CopiesOptions | null): void {
    this._pass = pass
    for (const pool of this.byName.values())
      pool.show(pass)
  }

  private _warn(name: string): void {
    if (this._unknown.has(name))
      return
    this._unknown.add(name)
    const similar = findSimilarName(name, [...this.byName.keys()])
    console.warn(`No instances are defined as "${name}": nothing is drawn until they are, with defineInstances${similar ? `. Did you mean "${similar}"?` : ''}`)
  }
}

const allPools = new WeakMap<Engine, InstancePools>()

export function getInstancePools(engine: Engine): InstancePools {
  let pools = allPools.get(engine)
  if (!pools)
    allPools.set(engine, pools = new InstancePools(engine))
  return pools
}

/**
 * Makes a mesh that is drawn many times in one draw call: once for each node that has an
 * {@link Instance} with its name. It can be called before or after the plugin is installed.
 *
 * With `levels`, the copies that are far away have a simpler geometry. Each level that is in view is
 * one draw call.
 *
 * The attributes are read from the fields of your own traits, on each frame. Fields that are smoothed
 * with the `interpolate` option of their trait are smooth in the shader too.
 *
 * Calling it again with the same name replaces the mesh. The geometry and the material are yours:
 * they are never disposed.
 *
 * @example
 * ```ts
 * const Walk = defineTrait({ phase: 0 }, { interpolate: { phase: 'number' } })
 *
 * const mesh = defineInstances(engine, 'creature', {
 *   geometry,
 *   material, // Its vertex shader has `attribute float aPhase;`
 *   capacity: 2000,
 *   attributes: { aPhase: [Walk, 'phase'] },
 * })
 * mesh.castShadow = true
 *
 * defineInstances(engine, 'tree', {
 *   levels: [{ geometry: near, until: 22 }, { geometry: middle, until: 50 }, { geometry: far }],
 *   material,
 *   cull: true,
 * })
 * ```
 *
 * @returns The mesh, which stays the same when it has to grow. With `levels`, it is the one of the
 * closest level and holds the others: they follow its shadows, its layers, its material and its order.
 */
export function defineInstances(engine: Engine, name: string, options: InstancesOptions): THREE.InstancedMesh {
  return getInstancePools(engine).define(name, options)
}

/** Removes a mesh made by {@link defineInstances}, and frees what it holds in the graphics card. */
export function removeInstances(engine: Engine, name: string): void {
  getInstancePools(engine).remove(name)
}
