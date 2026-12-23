import type { Engine, NodeId, TraitDefinition, TraitInstance } from '@ineka/engine'
import type { WorldMatrices } from './matrices'
import { defineTrait, findSimilarName, Transform } from '@ineka/engine'
import * as THREE from 'three'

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

export interface InstancesOptions {
  geometry: THREE.BufferGeometry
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
}

interface Attribute {
  readonly name: string
  readonly trait: TraitInstance
  readonly fields: readonly string[]
}

const COLOR_CACHE_SIZE = 1024
const colors = new Map<string, THREE.Color>()

function parseColor(value: string): THREE.Color {
  let color = colors.get(value)
  if (!color) {
    // A game that makes new colors all the time must not fill the memory.
    if (colors.size >= COLOR_CACHE_SIZE)
      colors.clear()
    colors.set(value, color = new THREE.Color(value))
  }
  return color
}

/** The copies of one mesh. They are packed again on each frame, so their order can change. */
export class InstancePool {
  public readonly mesh: THREE.InstancedMesh
  /** The node drawn by each copy, at the start of the array. */
  public nodes: Int32Array
  private _capacity: number
  private _count = 0
  /** The color that each copy was given last, to only write the ones that change. */
  private _colors: string[] = []
  private _hasNewColor = false
  private readonly _attributes: readonly Attribute[]

  constructor(engine: Engine, name: string, { geometry, material, capacity = 256, attributes = {} }: InstancesOptions) {
    this._capacity = Math.max(1, Math.ceil(capacity))
    this.nodes = new Int32Array(this._capacity)
    this._attributes = Object.entries(attributes).map(([attribute, [trait, ...fields]]) => {
      checkFields(name, attribute, trait, fields)
      return { name: attribute, trait: engine.get(trait), fields }
    })

    // The attributes of the copies must not end up in a geometry that other meshes use.
    this.mesh = new THREE.InstancedMesh(this._attributes.length > 0 ? shareGeometry(geometry) : geometry, material, this._capacity)
    this.mesh.name = name
    this.mesh.count = 0
    // The copies can be anywhere: the sphere that three.js computes once would hide them.
    this.mesh.frustumCulled = false
    this._allocate()
  }

  public get count(): number { return this._count }

  public begin(): void {
    this._count = 0
    this._hasNewColor = false
  }

  public add(nodeId: NodeId, color: string, matrices: Float32Array, offset: number): void {
    if (this._count === this._capacity)
      this._grow()
    const index = this._count++
    this.nodes[index] = nodeId

    const target = this.mesh.instanceMatrix.array
    const start = index * 16
    for (let i = 0; i < 16; i++)
      target[start + i] = matrices[offset + i]

    if (this._colors[index] !== color) {
      this._colors[index] = color
      this._hasNewColor = true
      parseColor(color).toArray(this.mesh.instanceColor!.array, index * 3)
    }
  }

  /** Reads the attributes, and tells three.js what to send to the graphics card. */
  public end(): void {
    const { mesh, nodes, _count: count } = this
    mesh.count = count
    // Computed again if the game looks for what is under the pointer by itself.
    mesh.boundingSphere = null
    mesh.boundingBox = null
    if (count === 0)
      return

    for (const { name, trait, fields } of this._attributes) {
      const attribute = mesh.geometry.getAttribute(name) as THREE.InstancedBufferAttribute
      for (let field = 0; field < fields.length; field++)
        readField(trait, trait.data[fields[field]] as ArrayLike<number>, nodes, count, attribute.array, field, fields.length)
      upload(attribute, count)
    }
    upload(mesh.instanceMatrix, count)
    // All of them: the ones of a frame that was not drawn may still have to be sent.
    if (this._hasNewColor)
      mesh.instanceColor!.needsUpdate = true
  }

  public destroy(): void {
    this.mesh.removeFromParent()
    this._free()
  }

  private _allocate(): void {
    const { mesh, _capacity: capacity } = this
    if (mesh.instanceMatrix.count !== capacity)
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3)
    this._colors = Array.from({ length: capacity }).fill('#ffffff') as string[]
    for (const { name, fields } of this._attributes)
      mesh.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(capacity * fields.length), fields.length).setUsage(THREE.DynamicDrawUsage))
  }

  /** Makes room for twice as many copies, in the middle of a frame: the ones that are there are kept. */
  private _grow(): void {
    const { instanceMatrix, instanceColor } = this.mesh
    const [colors, nodes] = [this._colors, this.nodes]
    this._free()
    this._capacity *= 2
    this._allocate()
    this.nodes = new Int32Array(this._capacity)
    this.nodes.set(nodes)
    this.mesh.instanceMatrix.array.set(instanceMatrix.array)
    this.mesh.instanceColor!.array.set(instanceColor!.array)
    colors.forEach((color, index) => this._colors[index] = color)
  }

  /** Frees what is in the graphics card for the copies, and leaves what comes from the game. */
  private _free(): void {
    this.mesh.dispose()
    if (this._attributes.length === 0)
      return
    const { geometry } = this.mesh
    const { index, attributes } = geometry
    // three.js frees all that it finds in the geometry: hide what is shared.
    geometry.index = null
    geometry.attributes = Object.fromEntries(this._attributes.map(({ name }) => [name, attributes[name]]))
    geometry.dispose()
    geometry.index = index
    geometry.attributes = attributes
  }
}

/** Sends the values of the copies that are used, and not the room that is left. */
function upload(attribute: THREE.BufferAttribute, count: number): void {
  // Those of a frame that was not drawn would still be there.
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0, count * attribute.itemSize)
  attribute.needsUpdate = true
}

function readField(trait: TraitInstance, values: ArrayLike<number>, nodes: Int32Array, count: number, target: THREE.TypedArray, offset: number, size: number): void {
  for (let i = 0; i < count; i++) {
    const nodeId = nodes[i]
    target[i * size + offset] = trait.hasNode(nodeId) ? values[nodeId] : 0
  }
}

/** A geometry with the same data as another one, but with room for attributes of its own. */
function shareGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.name = source.name
  geometry.index = source.index
  geometry.attributes = { ...source.attributes }
  geometry.morphAttributes = source.morphAttributes
  geometry.morphTargetsRelative = source.morphTargetsRelative
  geometry.groups = source.groups
  geometry.drawRange = source.drawRange
  geometry.boundingBox = source.boundingBox
  geometry.boundingSphere = source.boundingSphere
  geometry.userData = source.userData
  return geometry
}

function checkFields(name: string, attribute: string, trait: TraitDefinition<any>, fields: readonly string[]): void {
  if (fields.length < 1 || fields.length > 4)
    throw new Error(`The attribute ${attribute} of "${name}" needs 1 to 4 fields of ${trait.name}, not ${fields.length}`)
  for (const field of fields) {
    const column = trait.columns.find(({ key }) => key === field)
    if (!column) {
      const similar = findSimilarName(field, trait.columns.map(({ key }) => key))
      throw new Error(`The attribute ${attribute} of "${name}" reads ${trait.name}.${field}, which does not exist${similar ? `: did you mean "${similar}"?` : ''}`)
    }
    if (column.kind === 'object')
      throw new Error(`The attribute ${attribute} of "${name}" reads ${trait.name}.${field}, which is not a number`)
  }
}

/** All the instanced meshes of a game. They are there with or without the plugin, which draws them. */
export class InstancePools {
  public readonly byName = new Map<string, InstancePool>()
  /** Where the plugin puts them. */
  private _scene: THREE.Object3D | null = null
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
  }

  public update(matrices: WorldMatrices): void {
    for (const pool of this.byName.values())
      pool.begin()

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
      if (pool && visible[nodeId])
        pool.add(nodeId, color[nodeId], matrices.values, matrices.compute(nodeId))
    }

    for (const pool of this.byName.values())
      pool.end()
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
 * ```
 *
 * @returns The mesh, which stays the same when it has to grow.
 */
export function defineInstances(engine: Engine, name: string, options: InstancesOptions): THREE.InstancedMesh {
  return getInstancePools(engine).define(name, options)
}

/** Removes a mesh made by {@link defineInstances}, and frees what it holds in the graphics card. */
export function removeInstances(engine: Engine, name: string): void {
  getInstancePools(engine).remove(name)
}
