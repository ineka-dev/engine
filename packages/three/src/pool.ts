import type { Engine, NodeId, TraitDefinition, TraitInstance } from '@ineka/engine'
import type { InstancesLevel, InstancesOptions } from './instances'
import type { WorldMatrices } from './matrices'
import { findSimilarName } from '@ineka/engine'
import * as THREE from 'three'
import { extend } from './matrices'

/** Which copies a part of a frame draws, for the meshes that have `levels` or `cull`. */
export interface CopiesOptions {
  /**
   * How many levels simpler than for the camera of the game.
   * @default 0
   */
  simpler?: number
  /**
   * The closest level that a copy can have: 1 for the second one, `Infinity` for the simplest. The
   * copies that are far keep a simpler one.
   * @default 0
   */
  level?: number
  /**
   * Leaves out the same copies as for the camera of the game, in place of drawing all of them.
   * @default false
   */
  inView?: boolean
}

interface Attribute {
  readonly name: string
  readonly trait: TraitInstance
  readonly fields: readonly string[]
}

/** The values of an attribute, for each copy. */
interface CopyBuffer {
  readonly name: string
  readonly buffer: THREE.InstancedBufferAttribute
}

/** A copy that comes closer than this part of a limit has the closer level again. */
const BACK = 0.9
/** The place of a copy that is farther than the last level. */
const NOWHERE = 255
const MAX_LEVELS = 100

/** Draws the copies that are out of view in a shadow map: their shadow can be in the picture. */
class SortedMesh extends THREE.InstancedMesh {
  /** How many copies a shadow map draws. */
  public shadowCount = 0
  private _count = 0

  public override onBeforeShadow(): void {
    this._count = this.count
    this.count = this.shadowCount
  }

  public override onAfterShadow(): void {
    this.count = this._count
  }
}

/** The copies that have one level: their mesh, and its arrays, with the copies in view at the start. */
class Batch {
  public readonly mesh: THREE.InstancedMesh
  /** The node drawn by each copy. */
  public nodes: Int32Array
  /** How many copies are in view. */
  public seen = 0
  /** How many there are, with the ones out of view. */
  public total = 0
  /** How many are on their way to the graphics card in this frame. */
  private _sent = 0
  private _capacity: number
  /** The arrays of the mesh, which are written for each copy. */
  private _matrices!: THREE.TypedArray
  private _colors!: THREE.TypedArray
  private _before: THREE.TypedArray | null = null
  private _hasNewColor = false
  /** The most copies that there were: the colors of a frame that was not drawn may still have to be sent. */
  private _most = 0
  /**
   * What the shader reads in the geometry for each copy, in the order of the attributes. With a memory,
   * the matrices of the last frame are next, then the attributes of the last frame.
   */
  private _buffers: readonly CopyBuffer[] = []
  /** For each level that these copies were drawn with, its geometry with their buffers. */
  private readonly _geometries: THREE.BufferGeometry[] = []
  /** What the game has given to the mesh, while it is drawn with the material of another level. */
  private _material: THREE.Material | THREE.Material[] | null = null

  constructor(
    name: string,
    private readonly _level: number,
    private readonly _sources: readonly THREE.BufferGeometry[],
    material: THREE.Material | THREE.Material[],
    capacity: number,
    isSorted: boolean,
    private readonly _attributes: readonly Attribute[],
    /** Given when the shader needs what the copies had in the last frame. */
    private readonly _memory: Memory | null,
  ) {
    this._capacity = capacity
    this.nodes = new Int32Array(capacity)
    this.mesh = isSorted ? new SortedMesh(_sources[_level], material, capacity) : new THREE.InstancedMesh(_sources[_level], material, capacity)
    this.mesh.name = name
    this.mesh.count = 0
    // The copies can be anywhere: the sphere that three.js computes once would hide them.
    this.mesh.frustumCulled = false
    this._allocate()
    this.mesh.geometry = this._getGeometry(_level)
  }

  /** Starts a frame. */
  public begin(seen: number, total: number): void {
    this.seen = seen
    this.total = total
    this._sent = 0
    if (total > this._capacity)
      this._grow(total)
  }

  public write(index: number, nodeId: NodeId, matrices: WorldMatrices, colors: Float32Array): void {
    this.nodes[index] = nodeId
    copyMatrix(matrices.values, nodeId, this._matrices, index)
    if (this._before)
      copyMatrix(this._memory!.isKnown[nodeId] ? matrices.before : matrices.values, nodeId, this._before, index)

    const shown = this._colors
    const i = index * 3
    const j = nodeId * 3
    if (shown[i] !== colors[j] || shown[i + 1] !== colors[j + 1] || shown[i + 2] !== colors[j + 2]) {
      shown[i] = colors[j]
      shown[i + 1] = colors[j + 1]
      shown[i + 2] = colors[j + 2]
      this._hasNewColor = true
    }
  }

  /** Reads the attributes, once all the copies are written. */
  public end(): void {
    const { mesh, nodes, total } = this
    // The ranges of a frame that was not drawn would still be there.
    mesh.instanceMatrix.clearUpdateRanges()
    for (let i = 0; i < this._attributes.length; i++) {
      const { trait, fields } = this._attributes[i]
      const { buffer } = this._buffers[i]
      for (let field = 0; field < fields.length; field++)
        readField(trait, trait.data[fields[field]] as ArrayLike<number>, nodes, total, buffer.array, field, fields.length)
      this._memory?.exchange(i, fields.length, nodes, total, buffer.array, this._buffers[this._attributes.length + 1 + i].buffer.array)
    }
    for (const { buffer } of this._buffers)
      buffer.clearUpdateRanges()
    this._most = Math.max(this._most, total)
    if (this._hasNewColor) {
      mesh.instanceColor!.clearUpdateRanges()
      upload(mesh.instanceColor!, 0, this._most)
    }
    this._hasNewColor = false
    // Computed again if the game looks for what is under the pointer by itself.
    mesh.boundingSphere = null
    mesh.boundingBox = null
  }

  /** Tells three.js to send the first copies to the graphics card, without the ones that are already on their way. */
  public send(count: number): void {
    const { _sent: start } = this
    if (count <= start)
      return
    this._sent = count
    upload(this.mesh.instanceMatrix, start, count)
    for (const { buffer } of this._buffers)
      upload(buffer, start, count)
  }

  /** Changes how many copies are drawn. */
  public show(count: number): void {
    this.mesh.count = count
    if (this.mesh instanceof SortedMesh)
      this.mesh.shadowCount = Math.max(count, this._sent)
  }

  /** Draws the copies with another level, until `restore`. */
  public borrow(level: number, material: THREE.Material | THREE.Material[]): void {
    this._material = this.mesh.material
    this.mesh.material = material
    this.mesh.geometry = this._getGeometry(level)
  }

  public restore(): void {
    if (!this._material)
      return
    this.mesh.material = this._material
    this.mesh.geometry = this._getGeometry(this._level)
    this._material = null
  }

  public destroy(): void {
    this.mesh.removeFromParent()
    this._free()
  }

  private _getGeometry(level: number): THREE.BufferGeometry {
    // The attributes of the copies must not end up in a geometry that other meshes use.
    return this._buffers.length === 0 ? this._sources[level] : this._geometries[level] ??= shareGeometry(this._sources[level], this._buffers)
  }

  private _allocate(): void {
    const { mesh, _capacity: capacity } = this
    if (mesh.instanceMatrix.count !== capacity)
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3)
    this._buffers = this._attributes.map(({ name, fields }) => createBuffer(name, capacity, fields.length))
    this._matrices = mesh.instanceMatrix.array
    this._colors = mesh.instanceColor.array
    if (this._memory) {
      const before = createBuffer('instanceMatrixBefore', capacity, 16)
      this._before = before.buffer.array
      this._buffers = [...this._buffers, before, ...this._attributes.map(({ name, fields }) => createBuffer(`${name}Before`, capacity, fields.length))]
    }
    // Not for all the levels: some were never drawn.
    this._geometries.forEach((geometry) => {
      for (const { name, buffer } of this._buffers)
        geometry.setAttribute(name, buffer)
    })
  }

  /** Makes room for more copies, before they are written. */
  private _grow(count: number): void {
    this._free()
    while (this._capacity < count)
      this._capacity *= 2
    this._allocate()
    this.nodes = new Int32Array(this._capacity)
  }

  /** Frees what is in the graphics card for the copies, and leaves what comes from the game. */
  private _free(): void {
    this.mesh.dispose()
    this._geometries.forEach((geometry) => {
      const { index, attributes } = geometry
      // three.js frees all that it finds in the geometry: hide what is shared.
      geometry.index = null
      geometry.attributes = toAttributes(this._buffers)
      geometry.dispose()
      geometry.index = index
      geometry.attributes = attributes
    })
  }
}

/** What is known of the nodes drawn in the last frame. */
class Memory {
  /** The level of each node. */
  public levels = new Uint8Array(0)
  /** Whether each node of this frame was drawn in the last one too. */
  public isKnown = new Uint8Array(0)
  /** The values of each attribute, by node. */
  private readonly _values: Float32Array[] = []
  private _drawnAt = new Uint32Array(0)
  /** Another node can have the same number. */
  private _refs = new Float64Array(0)

  constructor(private readonly _engine: Engine) {}

  public begin(): void {
    const { maxNodes } = this._engine.graph
    if (this.levels.length >= maxNodes)
      return
    this.levels = extend(this.levels, new Uint8Array(maxNodes))
    this.isKnown = new Uint8Array(maxNodes)
    this._drawnAt = extend(this._drawnAt, new Uint32Array(maxNodes))
    this._refs = extend(this._refs, new Float64Array(maxNodes))
  }

  /** Remembers that a node has a copy in this frame. Returns whether it was in the last one too. */
  public visit(nodeId: NodeId, frame: number): boolean {
    const ref = this._engine.graph.getRef(nodeId)
    const wasDrawn = this._drawnAt[nodeId] === frame - 1 && this._refs[nodeId] === ref
    this._drawnAt[nodeId] = frame
    this._refs[nodeId] = ref
    return wasDrawn
  }

  /** Gives the values of the last frame for an attribute, and keeps the ones of this frame. */
  public exchange(attribute: number, size: number, nodes: Int32Array, count: number, now: THREE.TypedArray, before: THREE.TypedArray): void {
    let values = this._values[attribute] ?? new Float32Array(0)
    if (values.length < this.levels.length * size)
      values = this._values[attribute] = extend(values, new Float32Array(this.levels.length * size))
    for (let i = 0; i < count; i++) {
      const isKnown = this.isKnown[nodes[i]]
      const offset = nodes[i] * size
      for (let field = 0; field < size; field++) {
        const value = now[i * size + field]
        before[i * size + field] = isKnown ? values[offset + field] : value
        values[offset + field] = value
      }
    }
  }
}

/** What the camera of the game draws. */
const SEEN: CopiesOptions = { inView: true }

const view = new THREE.Matrix4()
const inverse = new THREE.Matrix4()
const eye = new THREE.Vector3()
const frustum = new THREE.Frustum()
/** The planes around the view: for each one, its normal and its constant. */
const planes = new Float64Array(6 * 4)

/** The copies of one mesh. They are packed again on each frame, so their order can change. */
export class InstancePool {
  /** The one that the game gets. With several levels, it is the closest one, and holds the others. */
  public readonly mesh: THREE.InstancedMesh
  /** The nodes that have a copy, at the start of the array. */
  public nodes: Int32Array
  private _count = 0
  /** One for each level. */
  private readonly _batches: readonly Batch[]
  /** The levels that have a material of their own. */
  private readonly _hasMaterial: readonly boolean[]

  /** Whether the shader needs what the copies had in the last frame. */
  public readonly keepsLast: boolean
  /** Whether each copy has to find its place: its level, and if it is in view. */
  private readonly _isSorted: boolean
  /** How far out of view a copy can be, or null when all of them are drawn. */
  private readonly _margin: number | null
  /** The squares of the distances where each level ends, and where a copy that comes back has it again. */
  private readonly _limits: { readonly out: Float64Array, readonly back: Float64Array }
  /** Holds the geometries of all the levels. */
  private readonly _sphere: THREE.Sphere
  private readonly _memory: Memory
  /** For each copy, twice its level, plus one when it is out of view. */
  private _places = new Uint8Array(0)
  /** How many copies there are in each place. */
  private readonly _sizes: Uint32Array
  /** Where the next copy of each place goes. */
  private readonly _next: Uint32Array
  /** Whether a pass of this frame, or of the last one, draws what is out of view. */
  private _isAllAsked = false
  private _wasAllAsked = false

  constructor(engine: Engine, name: string, options: InstancesOptions) {
    const { material, attributes = {}, cull = false, before = false } = options
    const levels = readLevels(name, options)
    const capacity = Math.max(1, Math.ceil(options.capacity ?? 256))
    this.nodes = new Int32Array(capacity)
    const read = Object.entries(attributes).map(([attribute, [trait, ...fields]]) => {
      checkFields(name, attribute, trait, fields)
      if (before && `${attribute}Before` in attributes)
        throw new Error(`"${name}" has an attribute ${attribute}Before: with "before", this is the name for the last value of ${attribute}`)
      return { name: attribute, trait: engine.get(trait), fields }
    })
    this._margin = cull ? (cull === true ? 0 : cull.margin ?? 0) : null
    this._isSorted = cull !== false || levels.length > 1 || levels[0].until !== undefined

    this.keepsLast = before
    this._memory = new Memory(engine)
    const geometries = levels.map(({ geometry }) => geometry)
    this._hasMaterial = levels.map(level => level.material !== undefined)
    this._batches = levels.map((level, i) => new Batch(i === 0 ? name : `${name} (level ${i + 1})`, i, geometries, level.material ?? material, capacity, this._isSorted, read, before ? this._memory : null))
    this.mesh = this._batches[0].mesh
    for (const { mesh } of this._batches.slice(1))
      this.mesh.add(mesh)

    const limits = levels.map(({ until = Number.POSITIVE_INFINITY }) => until)
    this._limits = { out: Float64Array.from(limits, limit => limit ** 2), back: Float64Array.from(limits, limit => (limit * BACK) ** 2) }
    this._sphere = this._isSorted ? getSphere(geometries) : new THREE.Sphere()
    this._sizes = new Uint32Array(levels.length * 2)
    this._next = new Uint32Array(levels.length * 2)
  }

  public get count(): number { return this._count }

  public begin(): void {
    this._count = 0
  }

  public add(nodeId: NodeId): void {
    if (this._count === this.nodes.length)
      this.nodes = extend(this.nodes, new Int32Array(this._count * 2))
    this.nodes[this._count++] = nodeId
  }

  /** The mesh that has the copy of a node, or null when it is too far to be drawn. */
  public getMesh(nodeId: NodeId): THREE.InstancedMesh | null {
    return this._isSorted ? this._batches[this._memory.levels[nodeId]]?.mesh ?? null : this.mesh
  }

  /** Puts each copy in its place, and tells three.js what to send to the graphics card. */
  public end(matrices: WorldMatrices, colors: Float32Array, camera: THREE.Camera, frame: number): void {
    const { mesh, nodes, _count: count, _batches: batches, _sizes: sizes, _next: next, _isSorted: isSorted } = this
    sizes.fill(0)
    if (isSorted || this.keepsLast)
      this._memory.begin()
    if (isSorted) {
      this._sort(matrices.values, camera, frame)
    }
    else {
      sizes[0] = count
      for (let i = 0; this.keepsLast && i < count; i++)
        this._memory.isKnown[nodes[i]] = Number(this._memory.visit(nodes[i], frame))
    }
    for (let level = 0; level < batches.length; level++) {
      const seen = sizes[level * 2]
      next[level * 2] = 0
      next[level * 2 + 1] = seen
      batches[level].begin(seen, seen + sizes[level * 2 + 1])
    }

    const places = this._places
    for (let i = 0; i < count; i++) {
      const place = isSorted ? places[i] : 0
      if (place !== NOWHERE)
        batches[place >> 1].write(next[place]++, nodes[i], matrices, colors)
    }

    // It is likely that a pass asks for the same as in the last frame: what is sent at once costs less.
    this._wasAllAsked = this._isAllAsked
    this._isAllAsked = false
    for (let level = 0; level < batches.length; level++) {
      const batch = batches[level]
      if (level > 0)
        this._follow(batch.mesh, this._hasMaterial[level])
      batch.end()
      batch.send(mesh.castShadow || this._wasAllAsked ? batch.total : batch.seen)
    }
    this._show(null)
  }

  /** Changes what is drawn, until the next call. Null is for the camera of the game. */
  public show(pass: CopiesOptions | null): void {
    // Always all the copies, and with one level.
    if (this._isSorted)
      this._show(pass)
  }

  public destroy(): void {
    for (const batch of this._batches)
      batch.destroy()
  }

  private _show(pass: CopiesOptions | null): void {
    const { _batches: batches } = this
    const { simpler = 0, level: closest = 0, inView = false } = pass ?? SEEN
    for (const batch of batches)
      batch.restore()
    // From the closest one: the others still have their own material.
    for (let level = 0; level < batches.length; level++) {
      const batch = batches[level]
      if (!inView)
        batch.send(batch.total)
      batch.show(inView ? batch.seen : batch.total)
      const drawn = Math.min(batches.length - 1, Math.max(level + simpler, closest))
      if (drawn > level)
        batch.borrow(drawn, batches[drawn].mesh.material)
      // The first one holds the others, and belongs to the game.
      if (level > 0)
        batch.mesh.visible = batch.mesh.count > 0 || (this.mesh.castShadow && batch.total > 0)
    }
    this._isAllAsked ||= !inView
  }

  /** What the game sets on the mesh that it has goes for all the levels. */
  private _follow(mesh: THREE.InstancedMesh, hasMaterial: boolean): void {
    const { mesh: first } = this
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = first.receiveShadow
    mesh.renderOrder = first.renderOrder
    mesh.layers.mask = first.layers.mask
    mesh.customDepthMaterial = first.customDepthMaterial
    mesh.customDistanceMaterial = first.customDistanceMaterial
    mesh.onBeforeRender = first.onBeforeRender
    mesh.onAfterRender = first.onAfterRender
    if (!hasMaterial)
      mesh.material = first.material
  }

  /** Finds the place of each copy, from where the camera is. */
  private _sort(matrices: Float32Array, camera: THREE.Camera, frame: number): void {
    const { nodes, _count: count, _sizes: sizes, _margin: margin, _memory: memory, mesh } = this
    const levelCount = this._batches.length
    const { out, back } = this._limits
    const { center, radius } = this._sphere
    if (this._places.length < count)
      this._places = new Uint8Array(nodes.length)
    const places = this._places

    // In the space of the mesh, which the game can have moved.
    mesh.updateWorldMatrix(true, false)
    const { matrixWorld } = mesh
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(matrixWorld).invert())
    const scale = matrixWorld.getMaxScaleOnAxis()
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(matrixWorld)
    frustum.setFromProjectionMatrix(view, camera.coordinateSystem, camera.reversedDepth).planes.forEach(({ normal, constant }, i) => {
      normal.toArray(planes, i * 4)
      planes[i * 4 + 3] = constant
    })

    for (let i = 0; i < count; i++) {
      const nodeId = nodes[i]
      const m = nodeId * 16
      const x = matrices[m] * center.x + matrices[m + 4] * center.y + matrices[m + 8] * center.z + matrices[m + 12]
      const y = matrices[m + 1] * center.x + matrices[m + 5] * center.y + matrices[m + 9] * center.z + matrices[m + 13]
      const z = matrices[m + 2] * center.x + matrices[m + 6] * center.y + matrices[m + 10] * center.z + matrices[m + 14]

      const distance = square(x - eye.x, y - eye.y, z - eye.z) * scale * scale
      const wasThere = memory.visit(nodeId, frame)
      const last = wasThere ? memory.levels[nodeId] : 0
      memory.isKnown[nodeId] = Number(wasThere && last < levelCount)
      let level = 0
      while (level < levelCount && distance > (last > level ? back[level] : out[level]))
        level++
      memory.levels[nodeId] = level
      if (level === levelCount) {
        places[i] = NOWHERE
        continue
      }

      let place = level * 2
      if (margin !== null) {
        const size = Math.sqrt(Math.max(
          square(matrices[m], matrices[m + 1], matrices[m + 2]),
          square(matrices[m + 4], matrices[m + 5], matrices[m + 6]),
          square(matrices[m + 8], matrices[m + 9], matrices[m + 10]),
        ))
        const reach = -(radius * size + margin / scale)
        for (let j = 0; j < planes.length; j += 4) {
          if (planes[j] * x + planes[j + 1] * y + planes[j + 2] * z + planes[j + 3] < reach) {
            place++
            break
          }
        }
      }
      places[i] = place
      sizes[place]++
    }
  }
}

function readLevels(name: string, { geometry, levels }: InstancesOptions): readonly InstancesLevel[] {
  if (!levels) {
    if (!geometry)
      throw new Error(`The instances "${name}" need a geometry, or levels that have one`)
    return [{ geometry }]
  }
  if (geometry)
    throw new Error(`The instances "${name}" have a geometry and levels: put the geometry in the first level`)
  if (levels.length < 1 || levels.length > MAX_LEVELS)
    throw new Error(`The instances "${name}" need 1 to ${MAX_LEVELS} levels, not ${levels.length}`)
  levels.forEach(({ until }, i) => {
    if (until === undefined && i < levels.length - 1)
      throw new Error(`The level ${i + 1} of "${name}" needs "until", the distance where the next one begins: only the last one can go on forever`)
    if (until !== undefined && !(until > (levels[i - 1]?.until ?? 0)))
      throw new Error(`The level ${i + 1} of "${name}" ends at ${until}, which is not farther than ${levels[i - 1]?.until ?? 0}: put the closest one first`)
  })
  return levels
}

/** The square of a length. In a hot loop, `**` is slower. */
function square(x: number, y: number, z: number): number {
  return x * x + y * y + z * z
}

/** The sphere that holds some geometries. */
function getSphere(geometries: readonly THREE.BufferGeometry[]): THREE.Sphere {
  const sphere = new THREE.Sphere()
  for (const geometry of geometries) {
    if (!geometry.boundingSphere)
      geometry.computeBoundingSphere()
    // Without positions, the shader puts them somewhere: they are never out of view.
    if (!(geometry.boundingSphere!.radius >= 0))
      return sphere.set(new THREE.Vector3(), Number.POSITIVE_INFINITY)
    sphere.union(geometry.boundingSphere!)
  }
  return sphere
}

/** Sends the values of some copies, and not the room that is left. */
function upload(attribute: THREE.BufferAttribute, start: number, end: number): void {
  attribute.addUpdateRange(start * attribute.itemSize, (end - start) * attribute.itemSize)
  attribute.needsUpdate = true
}

function createBuffer(name: string, capacity: number, size: number): CopyBuffer {
  return { name, buffer: new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage) }
}

function copyMatrix(source: Float32Array, from: number, target: THREE.TypedArray, to: number): void {
  const start = to * 16
  const offset = from * 16
  for (let i = 0; i < 16; i++)
    target[start + i] = source[offset + i]
}

function toAttributes(buffers: readonly CopyBuffer[]): Record<string, THREE.InstancedBufferAttribute> {
  return Object.fromEntries(buffers.map(({ name, buffer }) => [name, buffer]))
}

function readField(trait: TraitInstance, values: ArrayLike<number>, nodes: Int32Array, count: number, target: THREE.TypedArray, offset: number, size: number): void {
  for (let i = 0; i < count; i++) {
    const nodeId = nodes[i]
    target[i * size + offset] = trait.hasNode(nodeId) ? values[nodeId] : 0
  }
}

/** A geometry with the same data as another one, and with attributes of its own. */
function shareGeometry(source: THREE.BufferGeometry, own: readonly CopyBuffer[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.name = source.name
  geometry.index = source.index
  geometry.attributes = { ...source.attributes, ...toAttributes(own) }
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
