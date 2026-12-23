import type { DrawTrace } from '@ineka/engine'
import type { InstancesOptions, ThreeContext, ThreePluginOptions } from '../src'
import { addChild, createNode, defineTrait, destroyNode, Engine, Name, removeTrait, Transform } from '@ineka/engine'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineInstances, getWorldMatrix, gltfLoader, Instance, Model, pick, removeInstances, threePlugin, Transform3D } from '../src'

afterEach(() => vi.restoreAllMocks())

function createRenderer(width = 800, height = 600) {
  let ratio = 1
  const size = new THREE.Vector2(width, height)
  return {
    domElement: {} as HTMLCanvasElement,
    render: vi.fn<(scene: THREE.Object3D, camera: THREE.Camera) => void>(),
    getSize: (target: THREE.Vector2) => target.copy(size),
    setSize: (x: number, y: number) => void size.set(x, y),
    getPixelRatio: () => ratio,
    setPixelRatio: (value: number) => void (ratio = value),
  }
}

/** The camera is above the ground and a little behind, so that the center of the view is the origin. */
function setup(options: Partial<ThreePluginOptions<ReturnType<typeof createRenderer>>> = {}) {
  const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 500)
  camera.position.set(0, 30, 20)
  camera.lookAt(0, 0, 0)
  const renderer = createRenderer()
  const scene = new THREE.Scene()
  const engine = new Engine().use(threePlugin({ renderer, scene, camera, ...options }))
  return { engine, renderer, scene, camera }
}

function createBox(size = 1): THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> {
  return new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial())
}

function apply(object: THREE.Object3D | THREE.Matrix4, x: number, y: number, z: number): number[] {
  const matrix = object instanceof THREE.Matrix4 ? object : object.matrixWorld
  return round(new THREE.Vector3(x, y, z).applyMatrix4(matrix).toArray())
}

/** Without `-0`. */
function round(values: ArrayLike<number>): number[] {
  return Array.from(values, value => Math.round(value * 1000) / 1000 + 0)
}

describe('space', () => {
  it('puts the ground of the game on the one of three.js, and turns the same way', () => {
    const engine = new Engine()
    const node = createNode(engine, [Transform({ x: 3, y: 5, rotation: Math.PI / 2, scaleX: 2 })])
    const matrix = getWorldMatrix(engine, node)
    expect(apply(matrix, 0, 0, 0)).toEqual([3, 0, 5])
    // In 2D, a quarter of a turn goes from +x to +y.
    expect(apply(matrix, 1, 0, 0)).toEqual([3, 0, 7])
    expect(apply(matrix, 0, 1, 0)).toEqual([3, 1, 5])
  })

  it('lifts the front with pitch, and leans to the right with roll', () => {
    const engine = new Engine()
    const up = createNode(engine, [Transform3D({ pitch: Math.PI / 2, height: 4 })])
    expect(apply(getWorldMatrix(engine, up), 1, 0, 0)).toEqual([0, 5, 0])
    const right = createNode(engine, [Transform3D({ roll: Math.PI / 2, scaleHeight: 3 })])
    // The right of what looks towards +x is +z.
    expect(apply(getWorldMatrix(engine, right), 0, 1, 0)).toEqual([0, 0, 3])
  })

  it('gives the same place to an object, to an instance and to getWorldMatrix', () => {
    const { engine } = setup()
    const mesh = defineInstances(engine, 'box', { geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial() })
    const traits = [Transform({ x: 1, y: -2, rotation: 0.7, scaleX: 1.5, scaleY: 0.5 }), Transform3D({ height: 3, pitch: 0.4, roll: -0.9, scaleHeight: 2 })]
    const parent = createNode(engine, [Transform({ x: 10, y: 20, rotation: -2 }), Transform3D({ height: 1, pitch: 0.3, roll: 0.2 })])
    const object = createBox()
    const nodes = [createNode(engine, [...traits, Model({ object })]), createNode(engine, [...traits, Instance({ mesh: 'box' })])]
    for (const node of nodes)
      addChild(engine, parent, node)
    engine.step(0)
    const expected = apply(getWorldMatrix(engine, nodes[0]), 1, 2, 3)
    expect(apply(object, 1, 2, 3)).toEqual(expected)
    const matrix = new THREE.Matrix4()
    mesh.getMatrixAt(0, matrix)
    expect(apply(matrix, 1, 2, 3)).toEqual(expected)
  })

  it('works without the plugin, and without a Transform3D', () => {
    const engine = new Engine()
    const parent = createNode(engine, [Transform({ x: 5 }), Transform3D({ height: 2 })])
    const group = createNode(engine)
    const child = createNode(engine, [Transform({ y: 1 })])
    addChild(engine, parent, group)
    addChild(engine, group, child)
    expect(apply(getWorldMatrix(engine, child), 0, 0, 0)).toEqual([5, 2, 1])
    expect(apply(getWorldMatrix(engine, group), 0, 0, 0)).toEqual([5, 2, 0])
    expect(() => engine.step(0)).not.toThrow()
  })

  it('is smooth between two fixed steps', () => {
    const { engine } = setup()
    const object = createBox()
    const node = createNode(engine, [Transform(), Transform3D(), Model({ object })])
    engine.addSystem('fixed-step', () => {
      engine.get(Transform3D).data.height[node] += 1
    })
    engine.step(0)
    engine.step(25)
    expect(engine.time.alpha).toBeGreaterThan(0)
    expect(object.position.y).toBeCloseTo(engine.time.alpha, 4)
    expect(engine.get(Transform3D).data.height[node]).toBe(1)
  })
})

describe('models', () => {
  it('nests objects like their nodes', () => {
    const { engine, scene } = setup()
    const [body, turret] = [createBox(), createBox()]
    const child = createNode(engine, [Transform({ x: 1 }), Model({ object: turret })])
    const group = createNode(engine, [Transform({ y: 2 }), Transform3D({ height: 3 })])
    const parent = createNode(engine, [Transform({ x: 10 }), Model({ object: body })])
    addChild(engine, parent, group)
    addChild(engine, group, child)
    engine.step(0)
    expect(body.parent).toBe(scene)
    expect(turret.parent).toBe(body)
    expect(apply(turret, 0, 0, 0)).toEqual([11, 3, 2])

    engine.graph.removeChild(group, child)
    engine.step(16)
    expect(turret.parent).toBe(scene)
    expect(apply(turret, 0, 0, 0)).toEqual([1, 0, 0])
  })

  it('takes an object out with its node, and frees it only when it is asked to', () => {
    const { engine, scene } = setup()
    const [shared, own, child] = [createBox(), createBox(), createBox()]
    const freed: string[] = []
    for (const [name, { geometry, material }] of Object.entries({ shared, own, child })) {
      geometry.addEventListener('dispose', () => freed.push(`${name} geometry`))
      material.addEventListener('dispose', () => freed.push(`${name} material`))
    }
    const nodes = [createNode(engine, [Model({ object: shared })]), createNode(engine, [Model({ object: own, dispose: true })])]
    const childNode = createNode(engine, [Model({ object: child })])
    addChild(engine, nodes[1], childNode)
    engine.step(0)
    destroyNode(engine, nodes[0])
    removeTrait(engine, nodes[1], Model)
    expect(scene.children).toHaveLength(0)
    expect(freed).toEqual(['own geometry', 'own material'])
    engine.step(16)
    expect(child.parent).toBe(scene)
  })

  it('leaves alone what the game has put in the scene', () => {
    const { engine, scene } = setup()
    const [tree, layer, object, first, second] = [createBox(), new THREE.Group(), createBox(), createBox(), createBox()]
    scene.add(tree, layer)
    layer.add(object)
    createNode(engine, [Transform({ x: 3 }), Model({ object })])
    const node = createNode(engine, [Model({ object: first })])
    engine.step(0)
    expect(object.parent).toBe(layer)
    expect(object.position.x).toBe(3)
    engine.get(Model).data.object[node] = second
    engine.step(16)
    expect(first.parent).toBeNull()
    expect(second.parent).toBe(scene)

    engine.uninstall('three')
    expect(scene.children).toEqual([tree, layer])
    expect(layer.children).toEqual([object])
    expect(engine.context.view).toBeUndefined()
    expect(engine.context.three).toBeUndefined()
  })
})

describe('instances', () => {
  const Walk = defineTrait({ phase: 0, x: 0, y: 0, isHurt: false }, { name: 'Walk', interpolate: { phase: 'number' } })

  function getAttribute(mesh: THREE.InstancedMesh, name: string): number[] {
    const attribute = mesh.geometry.getAttribute(name)
    return round(attribute.array).slice(0, mesh.count * attribute.itemSize)
  }

  it('draws each node once, with its color and what the shader asks for', () => {
    const { engine, scene } = setup()
    const geometry = new THREE.BoxGeometry()
    const mesh = defineInstances(engine, 'creature', {
      geometry,
      material: new THREE.MeshBasicMaterial(),
      capacity: 4,
      attributes: { aPhase: [Walk, 'phase'], aPush: [Walk, 'x', 'y', 'isHurt'] },
    })
    const first = createNode(engine, [Transform({ x: 1 }), Walk({ phase: 0.5, x: 1, y: 2, isHurt: true }), Instance({ mesh: 'creature', color: '#ff0000' })])
    createNode(engine, [Transform({ x: 2 }), Instance({ mesh: 'creature' })])
    engine.step(0)
    expect(mesh.parent).toBe(scene)
    expect(mesh.count).toBe(2)
    expect(getAttribute(mesh, 'aPhase')).toEqual([0.5, 0])
    expect(getAttribute(mesh, 'aPush')).toEqual([1, 2, 1, 0, 0, 0])
    expect(round(mesh.instanceColor!.array).slice(0, 6)).toEqual([1, 0, 0, 1, 1, 1])
    // The geometry of the game can be used by other meshes.
    expect(Object.keys(geometry.attributes)).toEqual(['position', 'normal', 'uv'])
    expect(mesh.geometry.getAttribute('position')).toBe(geometry.getAttribute('position'))

    engine.get(Instance).data.visible[first] = 0
    engine.step(16)
    expect(mesh.count).toBe(1)
    expect(round(mesh.instanceMatrix.array)[12]).toBe(2)
    expect(round(mesh.instanceColor!.array).slice(0, 3)).toEqual([1, 1, 1])
  })

  it('grows, and follows the nodes that come and go', () => {
    const { engine } = setup()
    const mesh = defineInstances(engine, 'shot', { geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial(), capacity: 2, attributes: { aPhase: [Walk, 'phase'] } })
    const colors = ['#ff0000', '#00ff00', '#0000ff']
    const create = (i: number): number => createNode(engine, [Transform({ x: i }), Walk({ phase: i }), Instance({ mesh: 'shot', color: colors[i % 3] })])
    let nodes = Array.from({ length: 50 }, (_, i) => create(i))
    const check = (): void => {
      expect(mesh.count).toBe(nodes.length)
      const drawn = getAttribute(mesh, 'aPhase').map((phase, i) => ({ phase, x: mesh.instanceMatrix.array[i * 16 + 12], color: round(mesh.instanceColor!.array.slice(i * 3, i * 3 + 3)) }))
      for (const { phase, x, color } of drawn) {
        expect(x).toBe(phase)
        expect(color).toEqual([0, 1, 2].map(channel => channel === phase % 3 ? 1 : 0))
      }
      expect(new Set(drawn.map(({ x }) => x))).toEqual(new Set(nodes.map(node => engine.get(Transform).data.x[node])))
    }
    engine.step(0)
    check()
    for (let frame = 1; frame < 6; frame++) {
      for (const node of nodes.splice(frame, 20))
        destroyNode(engine, node)
      nodes = [...nodes, ...Array.from({ length: 23 }, (_, i) => create(frame * 100 + i))]
      engine.step(frame * 16)
      check()
    }
  })

  it('can be defined before the plugin, replaced and removed', () => {
    const engine = new Engine()
    const options = { geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial() }
    const before = defineInstances(engine, 'a', options)
    const scene = new THREE.Scene()
    engine.use(threePlugin({ renderer: createRenderer(), scene, camera: new THREE.PerspectiveCamera() }))
    expect(scene.children).toEqual([before])
    const after = defineInstances(engine, 'a', options)
    expect(scene.children).toEqual([after])
    removeInstances(engine, 'a')
    expect(scene.children).toEqual([])
  })

  it('explains a wrong name once', () => {
    const { engine } = setup()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const options = { geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial() }
    defineInstances(engine, 'creature', options)
    createNode(engine, [Instance({ mesh: 'craeture' })])
    engine.step(0)
    engine.step(16)
    expect(warn).toHaveBeenCalledOnce()
    expect(warn.mock.calls[0][0]).toContain('Did you mean "creature"?')
    expect(() => defineInstances(engine, 'b', { ...options, attributes: { aPhase: [Walk, 'phaze'] } })).toThrow('did you mean "phase"?')
    expect(() => defineInstances(engine, 'b', { ...options, attributes: { aPhase: [Walk] } })).toThrow('1 to 4 fields')
  })
})

describe('levels and culling', () => {
  const Life = defineTrait({ value: 0 }, { name: 'Life' })
  const [near, middle, far] = [new THREE.BoxGeometry(1, 1, 1, 4, 4, 4), new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), new THREE.BoxGeometry()]
  const material = new THREE.MeshBasicMaterial()
  const levels = [{ geometry: near, until: 20 }, { geometry: middle, until: 50 }, { geometry: far }]

  /** The camera is at the origin and looks towards +x, on the ground. */
  function setupFlat(options: Parameters<typeof setup>[0] = {}) {
    const game = setup(options)
    game.camera.position.set(0, 0, 0)
    game.camera.lookAt(1, 0, 0)
    const create = (x: number, y = 0): number => createNode(game.engine, [Transform({ x, y }), Life({ value: x }), Instance({ mesh: 'tree' })])
    let time = 0
    const step = (): void => game.engine.step(time += 16)
    return { ...game, create, step }
  }

  /** For each level, where its copies are, and what the shader reads for them. */
  function read(mesh: THREE.InstancedMesh, count = (each: THREE.InstancedMesh) => each.count) {
    return [mesh, ...mesh.children as THREE.InstancedMesh[]].map(each => Array.from({ length: each.visible ? count(each) : 0 }, (_, i) => {
      const x = each.instanceMatrix.array[i * 16 + 12]
      const life = each.geometry.getAttribute('aLife')
      if (life)
        expect(life.array[i]).toBe(x)
      return x
    }).sort((a, b) => a - b))
  }

  it('gives each copy the level of its distance, in one mesh for each level', () => {
    const { engine, scene, create, step } = setupFlat()
    const cheap = new THREE.MeshBasicMaterial()
    const mesh = defineInstances(engine, 'tree', { levels: [levels[0], levels[1], { geometry: far, material: cheap }], material, capacity: 1, attributes: { aLife: [Life, 'value'] } })
    for (const x of [5, 10, 30, 60, 90, 120])
      create(x)
    mesh.castShadow = true
    mesh.layers.set(2)
    step()
    expect(scene.children).toEqual([mesh])
    expect(read(mesh)).toEqual([[5, 10], [30], [60, 90, 120]])
    const meshes = [mesh, ...mesh.children as THREE.InstancedMesh[]]
    expect(meshes.map(({ geometry }) => geometry.getAttribute('position'))).toEqual([near, middle, far].map(geometry => geometry.getAttribute('position')))
    expect(meshes.map(({ castShadow }) => castShadow)).toEqual([true, true, true])
    expect(meshes.map(({ layers }) => layers.mask)).toEqual([4, 4, 4])
    const other = mesh.material = new THREE.MeshBasicMaterial()
    step()
    expect(meshes.map(({ material }) => material)).toEqual([other, other, cheap])
    expect(Object.keys(near.attributes)).toEqual(['position', 'normal', 'uv'])
  })

  it('does not go back and forth at a limit, and forgets who was there', () => {
    const { engine, create, step } = setupFlat()
    const mesh = defineInstances(engine, 'tree', { levels, material })
    const node = create(19)
    const { x } = engine.get(Transform).data
    const { visible } = engine.get(Instance).data
    const getLevel = (): number => {
      step()
      return read(mesh).findIndex(copies => copies.length > 0)
    }
    expect(getLevel()).toBe(0)
    x[node] = 20.5
    expect(getLevel()).toBe(1)
    // It has to come back by 10 %.
    x[node] = 18.5
    expect(getLevel()).toBe(1)
    x[node] = 17.5
    expect(getLevel()).toBe(0)
    x[node] = 60
    expect(getLevel()).toBe(2)
    x[node] = 18.5
    expect(getLevel()).toBe(1)

    // Nobody has seen it change.
    visible[node] = 0
    step()
    visible[node] = 1
    expect(getLevel()).toBe(0)
    x[node] = 21
    expect(getLevel()).toBe(1)
    destroyNode(engine, node)
    expect(create(18.5)).toBe(node)
    expect(getLevel()).toBe(0)
  })

  it('draws nothing farther than the last level', () => {
    const { engine, create, step } = setupFlat()
    const mesh = defineInstances(engine, 'tree', { levels: [levels[0], { geometry: far, until: 40 }], material })
    const nodes = [create(10), create(30), create(50)]
    step()
    expect(read(mesh)).toEqual([[10], [30]])
    expect(nodes.map(node => engine.context.view!.getBounds(node) !== null)).toEqual([true, true, false])
  })

  it('leaves out what the camera does not see, with the size of each copy and a margin', () => {
    const { engine, camera, create, step } = setupFlat()
    const mesh = defineInstances(engine, 'tree', { geometry: near, material, cull: true })
    create(10)
    create(-10)
    const side = create(10, 9)
    step()
    expect(read(mesh)).toEqual([[10]])
    engine.get(Transform).data.scaleX[side] = 10
    step()
    expect(read(mesh)).toEqual([[10, 10]])

    const wide = defineInstances(engine, 'tree', { geometry: near, material, cull: { margin: 8 } })
    engine.get(Transform).data.scaleX[side] = 1
    step()
    expect(read(wide)).toEqual([[10, 10]])
    // A system that runs before the drawing has turned the camera.
    engine.addSystem('render', () => camera.lookAt(-1, 0, 0), { before: 'three' })
    step()
    expect(read(wide)).toEqual([[-10]])
  })

  it('sorts in the space of a mesh that the game has moved', () => {
    const { engine, create, step } = setupFlat()
    const mesh = defineInstances(engine, 'tree', { levels, material, cull: true })
    mesh.position.set(40, 0, 0)
    mesh.scale.setScalar(2)
    // In the world, they are at 30, 60 and -20.
    for (const x of [-5, 10, -30])
      create(x)
    step()
    expect(read(mesh)).toEqual([[], [-5], [10]])
  })

  it('keeps the shadows of what is out of view, in a shadow map', () => {
    const { engine, create, step } = setupFlat()
    const mesh = defineInstances(engine, 'tree', { levels, material, cull: true, attributes: { aLife: [Life, 'value'] } })
    for (const x of [5, 10, 30, -5, -60])
      create(x)
    const readShadow = (): number[][] => read(mesh, (each) => {
      // What three.js calls around the drawing of a shadow.
      each.onBeforeShadow(...[] as unknown as Parameters<typeof each.onBeforeShadow>)
      const { count } = each
      each.onAfterShadow(...[] as unknown as Parameters<typeof each.onAfterShadow>)
      return count
    })
    step()
    expect(readShadow()).toEqual([[5, 10], [30], []])
    mesh.castShadow = true
    step()
    expect(read(mesh)).toEqual([[5, 10], [30], []])
    expect(readShadow()).toEqual([[-5, 5, 10], [30], [-60]])
    expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 48 }])
  })

  it('draws all the copies in a pass that asks for it, with simpler levels', () => {
    const render = vi.fn<NonNullable<ThreePluginOptions['render']>>()
    const { engine, create, step } = setupFlat({ render })
    const cheap = new THREE.MeshBasicMaterial()
    const mesh = defineInstances(engine, 'tree', { levels: [...levels.slice(0, 2), { geometry: far, material: cheap }], material, cull: true, attributes: { aLife: [Life, 'value'] } })
    const getName = (each: THREE.InstancedMesh): string => {
      const level = [near, middle, far].findIndex(source => source.getAttribute('position') === each.geometry.getAttribute('position'))
      expect(each.material).toBe(level === 2 ? cheap : material)
      return ['near', 'middle', 'far'][level]
    }
    const drawn: Record<string, unknown> = {}
    const note = (name: string) => (): void => {
      drawn[name] = read(mesh).map((copies, i) => [copies, getName([mesh, ...mesh.children as THREE.InstancedMesh[]][i])])
    }
    render.mockImplementation((_, { withCopies }) => {
      note('scene')()
      drawn.sent = { ...mesh.instanceMatrix.updateRanges }
      withCopies({}, note('all'))
      withCopies({ simpler: 1 }, () => {
        note('simpler')()
        withCopies({ level: Number.POSITIVE_INFINITY, inView: true }, note('simplest'))
        note('simpler again')()
      })
      withCopies({ level: 1 }, note('from the second'))
      note('scene again')()
      expect(() => withCopies({ simpler: 2 }, () => {
        throw new Error('from the game')
      })).toThrow('from the game')
    })
    for (const x of [5, 30, 60, -5, -30, -60])
      create(x)
    for (let i = 0; i < 2; i++) {
      step()
      const all = [[-5, 5], [-30, 30], [-60, 60]]
      expect(drawn).toEqual({
        'scene': [[[5], 'near'], [[30], 'middle'], [[60], 'far']],
        // The second time, what the pass needs leaves with the rest.
        'sent': { 0: { start: 0, count: i === 0 ? 16 : 32 } },
        'all': [[all[0], 'near'], [all[1], 'middle'], [all[2], 'far']],
        'simpler': [[all[0], 'middle'], [all[1], 'far'], [all[2], 'far']],
        'simplest': [[[5], 'far'], [[30], 'far'], [[60], 'far']],
        'simpler again': [[all[0], 'middle'], [all[1], 'far'], [all[2], 'far']],
        'from the second': [[all[0], 'middle'], [all[1], 'middle'], [all[2], 'far']],
        'scene again': [[[5], 'near'], [[30], 'middle'], [[60], 'far']],
      })
      expect(getName(mesh)).toBe('near')
    }
  })

  it('grows, and follows the nodes that come and go', () => {
    const { engine, camera, create, step } = setupFlat()
    const mesh = defineInstances(engine, 'tree', { levels, material, capacity: 2, cull: true, attributes: { aLife: [Life, 'value'] } })
    let nodes: number[] = []
    mesh.castShadow = true
    for (let frame = 0; frame < 8; frame++) {
      for (const node of nodes.splice(frame, 30))
        destroyNode(engine, node)
      nodes = [...nodes, ...Array.from({ length: 45 }, (_, i) => create((i * 37 + frame * 11) % 200 - 100))]
      camera.lookAt(frame % 2 ? 1 : -1, 0, 0)
      step()
      const { x } = engine.get(Transform).data
      const all = nodes.map(node => x[node]).sort((a, b) => a - b)
      expect(read(mesh, each => (each as { shadowCount?: number }).shadowCount!).flat().sort((a, b) => a - b)).toEqual(all)
      // The ones at the camera are on both sides.
      expect(read(mesh).flat().sort((a, b) => a - b)).toEqual(all.filter(value => frame % 2 ? value >= 0 : value <= 0))
    }
  })

  it('finds the nodes that have a level, and what is out of view has a box too', () => {
    const { engine, create, step } = setupFlat()
    defineInstances(engine, 'tree', { levels, material, cull: true })
    const behind = create(60)
    const tree = create(30)
    const hidden = create(-30)
    step()
    const view = engine.context.view!
    expect(pick(engine, 400, 300)?.node).toBe(tree)
    expect(pick(engine, 400, 300, { where: node => node !== tree })?.node).toBe(behind)
    expect(view.getBounds(tree)!.width).toBeGreaterThan(view.getBounds(behind)!.width)
    expect(view.getBounds(hidden)).toBeNull()
    expect(view.getHeight!(hidden)).toBe(0)
  })

  it('explains what is wrong with the levels', () => {
    const engine = new Engine()
    const define = (options: object) => () => defineInstances(engine, 'tree', { material, ...options } as unknown as InstancesOptions)
    expect(define({})).toThrow('need a geometry, or levels')
    expect(define({ geometry: near, levels })).toThrow('put the geometry in the first level')
    expect(define({ levels: [] })).toThrow('1 to 100 levels, not 0')
    expect(define({ levels: [{ geometry: near }, { geometry: far }] })).toThrow('The level 1 of "tree" needs "until"')
    expect(define({ levels: [{ geometry: near, until: 20 }, { geometry: far, until: 10 }] })).toThrow('The level 2 of "tree" ends at 10, which is not farther than 20')
  })
})

describe('the last frame', () => {
  const Life = defineTrait({ value: 0, x: 0 }, { name: 'Life' })
  const geometry = new THREE.BoxGeometry()
  const material = new THREE.MeshBasicMaterial()

  /** For each node, what its copy has now and what it had before. */
  function read(mesh: THREE.InstancedMesh, nodes: number[], ids: string) {
    const all: Record<number, number[]> = {}
    for (const each of [mesh, ...mesh.children as THREE.InstancedMesh[]]) {
      const get = (name: string): ArrayLike<number> => each.geometry.getAttribute(name).array
      for (let i = 0; i < each.count; i++)
        all[nodes.indexOf(get(ids)[i * 2])] = [each.instanceMatrix.array[i * 16 + 12], get('instanceMatrixBefore')[i * 16 + 12], get(ids)[i * 2 + 1], get(`${ids}Before`)[i * 2 + 1]]
    }
    return all
  }

  it.each([
    ['one mesh', { geometry }],
    ['levels', { levels: [{ geometry, until: 45 }, { geometry }], cull: true }],
  ])('gives the shader what each copy had, whatever its place in %s', (_, options) => {
    const { engine } = setup()
    const { x } = engine.get(Transform).data
    const life = engine.get(Life).data
    const create = (at: number): number => {
      const node = createNode(engine, [Transform({ x: at }), Life({ x: at }), Instance({ mesh: 'tree' })])
      life.value[node] = node
      return node
    }
    const mesh = defineInstances(engine, 'tree', { ...options, material, capacity: 1, before: true, attributes: { aLife: [Life, 'value', 'x'] } } as InstancesOptions)
    const nodes = [create(1), create(2), create(3)]
    engine.step(0)
    expect(read(mesh, nodes, 'aLife')).toEqual({ 0: [1, 1, 1, 1], 1: [2, 2, 2, 2], 2: [3, 3, 3, 3] })

    const move = (by: number): void => nodes.forEach((node) => {
      x[node] += by
      life.x[node] += by
    })
    move(10)
    engine.step(16)
    expect(read(mesh, nodes, 'aLife')).toEqual({ 0: [11, 1, 11, 1], 1: [12, 2, 12, 2], 2: [13, 3, 13, 3] })

    // The first one goes, so the others are packed elsewhere. Another node takes its number.
    destroyNode(engine, nodes[0])
    nodes[0] = create(5)
    move(1)
    engine.get(Instance).data.visible[nodes[1]] = 0
    engine.step(32)
    expect(read(mesh, nodes, 'aLife')).toEqual({ 0: [6, 6, 6, 6], 2: [14, 13, 14, 13] })
    engine.get(Instance).data.visible[nodes[1]] = 1
    move(-20)
    engine.step(48)
    expect(read(mesh, nodes, 'aLife')).toEqual({ 0: [-14, 6, -14, 6], 1: [-7, -7, -7, -7], 2: [-6, 14, -6, 14] })
    engine.step(64)
    expect(Object.values(read(mesh, nodes, 'aLife')).every(([now, before]) => now === before)).toBe(true)
  })

  it('keeps it when the engine makes room for more nodes, and not when the plugin was away', () => {
    const camera = new THREE.OrthographicCamera(-500, 500, 500, -500)
    camera.position.set(0, 50, 0)
    camera.lookAt(0, 0, 0)
    const engine = new Engine({ initialCapacity: 4 })
    const plugin = (): Parameters<Engine['use']>[0] => threePlugin({ renderer: createRenderer(), scene: new THREE.Scene(), camera })
    engine.use(plugin())
    const mesh = defineInstances(engine, 'tree', { geometry, material, before: true, attributes: { aLife: [Life, 'value', 'x'] } })
    const nodes = [createNode(engine, [Transform({ x: 1 }), Life({ x: 1 }), Instance({ mesh: 'tree' })])]
    engine.get(Life).data.value[nodes[0]] = nodes[0]
    engine.step(0)
    for (let i = 0; i < 20; i++)
      createNode(engine)
    engine.get(Transform).data.x[nodes[0]] = 2
    engine.get(Life).data.x[nodes[0]] = 2
    engine.step(16)
    expect(read(mesh, nodes, 'aLife')).toEqual({ 0: [2, 1, 2, 1] })

    engine.uninstall('three')
    engine.use(plugin())
    engine.get(Transform).data.x[nodes[0]] = 3
    engine.step(32)
    expect(read(mesh, nodes, 'aLife')).toEqual({ 0: [3, 3, 2, 2] })
  })

  it('does not take an old value for a copy that comes back from too far', () => {
    const { engine, camera } = setup()
    camera.position.set(0, 0, 0)
    const mesh = defineInstances(engine, 'tree', { levels: [{ geometry, until: 40 }], material, before: true, attributes: { aLife: [Life, 'value', 'x'] } })
    const node = createNode(engine, [Life(), Instance({ mesh: 'tree' })])
    const { x } = engine.get(Transform).data
    const life = engine.get(Life).data
    life.value[node] = node
    const seen = [10, 60, 38, 30, 31].map((at, i) => {
      x[node] = life.x[node] = at
      engine.step(i * 16)
      return read(mesh, [node], 'aLife')[0]
    })
    expect(seen).toEqual([[10, 10, 10, 10], undefined, undefined, [30, 30, 30, 30], [31, 30, 31, 30]])
  })

  it('gives where an object was, once it is asked for', () => {
    const seen: number[][] = []
    const [body, turret] = [createBox(), createBox()]
    body.add(turret)
    turret.position.x = 100
    const { engine, scene } = setup({
      render: (_, { getMatrixBefore }) => {
        seen.push([body, turret].map(object => getMatrixBefore(object).elements[12]))
      },
    })
    const node = createNode(engine, [Model({ object: body })])
    const { x } = engine.get(Transform).data
    for (let i = 1; i < 4; i++) {
      x[node] = i
      // The game can compute the matrices before the plugin does.
      turret.position.x += 10
      turret.updateWorldMatrix(true, false)
      engine.step(i * 16)
    }
    expect(seen).toEqual([[1, 111], [1, 111], [2, 122]])
    body.visible = false
    engine.step(64)
    body.visible = true
    x[node] = 9
    engine.step(80)
    expect(seen.at(-1)).toEqual([9, 139])
    expect(scene.children).toContain(body)
  })

  it('explains a name that is taken', () => {
    const attributes = { aLife: [Life, 'x'], aLifeBefore: [Life, 'x'] } as const
    expect(() => defineInstances(new Engine(), 'tree', { geometry, material, attributes, before: true })).toThrow('has an attribute aLifeBefore')
  })
})

describe('view', () => {
  it('converts between the ground and the view, at any height', () => {
    const { engine } = setup()
    const view = engine.context.view!
    expect(round(Object.values(view.viewToWorld(400, 300)))).toEqual([0, 0])
    for (const height of [0, 5]) {
      const { x, y } = view.worldToView(4, -7, height)
      expect(round(Object.values(view.viewToWorld(x, y, height)))).toEqual([4, -7])
    }
    // Up in the view is far away, and high is up.
    expect(view.viewToWorld(400, 0).y).toBeLessThan(-5)
    expect(view.worldToView(0, 0, 5).y).toBeLessThan(300)
  })

  it('gives a far point above the horizon, and a point out of the view for what is behind the camera', () => {
    const { engine, camera } = setup()
    camera.position.set(0, 2, 0)
    camera.lookAt(0, 2, -10)
    const view = engine.context.view!
    const sky = view.viewToWorld(500, 10)
    expect(Object.values(sky).every(Number.isFinite)).toBe(true)
    expect(sky.y).toBeLessThan(-300)
    const behind = view.worldToView(1, 10)
    expect(behind.x).toBeGreaterThan(800)
    expect(behind.y).toBeGreaterThan(600)
  })

  it('gives the box of a node on screen', () => {
    const { engine } = setup()
    defineInstances(engine, 'box', { geometry: new THREE.BoxGeometry(2, 2, 2), material: new THREE.MeshBasicMaterial() })
    const object = createBox(2)
    const model = createNode(engine, [Transform({ x: 5 }), Model({ object })])
    const instance = createNode(engine, [Transform({ x: 5 }), Instance({ mesh: 'box' })])
    const nothing = createNode(engine, [Transform()])
    const view = engine.context.view!
    expect(view.getBounds(model)).toBeNull()
    expect(view.getBounds(instance)).toBeNull()
    engine.step(0)
    const bounds = view.getBounds(model)!
    const center = view.worldToView(5, 0)
    expect(bounds.x).toBeLessThan(center.x)
    expect(bounds.x + bounds.width).toBeGreaterThan(center.x)
    expect(bounds.width).toBeGreaterThan(20)
    expect(bounds.width).toBeLessThan(80)
    expect(round(Object.values(view.getBounds(instance)!))).toEqual(round(Object.values(bounds)))
    expect(view.getBounds(nothing)).toBeNull()
    object.visible = false
    expect(view.getBounds(model)).toBeNull()
  })

  it('tells how high a node is, with what holds it', () => {
    const { engine } = setup()
    const deck = createNode(engine, [Transform3D({ height: 4 }), Model({ object: createBox() })])
    const gun = createNode(engine, [Transform3D({ height: 1 }), Model({ object: createBox() })])
    const shot = createNode(engine, [Transform3D({ height: 7 }), Instance({ mesh: 'shot' })])
    const flat = createNode(engine, [Transform()])
    addChild(engine, deck, gun)
    defineInstances(engine, 'shot', { geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial() })
    engine.step()
    expect([deck, gun, shot, flat].map(engine.context.view!.getHeight!)).toEqual([4, 5, 7, 0])
  })

  it('finds the closest node under a point', () => {
    const { engine, scene } = setup()
    // A roof without a node, over all of it.
    const roof = createBox(20)
    roof.position.y = 15
    scene.add(roof)
    defineInstances(engine, 'box', { geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial() })
    const low = createNode(engine, [Instance({ mesh: 'box' })])
    createNode(engine, [Transform({ x: 9 }), Instance({ mesh: 'box' })])
    const high = createNode(engine, [Transform3D({ height: 3 }), Model({ object: createBox() })])
    engine.step(0)
    const view = engine.context.view!
    expect(pick(engine, 400, 300)?.node).toBe(low)
    const above = view.worldToView(0, 0, 3)
    const hit = pick(engine, above.x, above.y)!
    expect(hit.node).toBe(high)
    expect(hit.height).toBeGreaterThan(2.5)
    expect(view.pick!(above.x, above.y)).toBe(high)
    expect(pick(engine, above.x, above.y, { where: node => node !== high })).toBeNull()
    expect(pick(engine, 10, 10)).toBeNull()
    destroyNode(engine, low)
    expect(pick(engine, 400, 300)).toBeNull()
  })

  it('moves the camera of the game for a camera of the engine, and puts it back', () => {
    const { engine, camera } = setup()
    const view = engine.context.view!
    const start = camera.position.toArray()
    view.setCamera({ x: 50, y: -20, zoom: 2, rotation: Math.PI / 2 })
    expect(round(Object.values(view.viewToWorld(400, 300)))).toEqual([50, -20])
    // Half as far, and a quarter of a turn around it.
    expect(round(camera.position.toArray())).toEqual([40, 15, -20])
    view.setCamera({ x: 0, y: 0, zoom: 1, rotation: 0 })
    expect(round(camera.position.toArray())).toEqual(start)
    view.setCamera(null)
    expect(camera.position.toArray()).toEqual(start)
  })
})

describe('drawing', () => {
  it('lets the game draw, with matrices that are up to date and computed once', () => {
    const passes: number[] = []
    const object = createBox()
    const render = vi.fn((_: number, three: ThreeContext) => {
      expect(three.scene.matrixWorldAutoUpdate).toBe(false)
      passes.push(object.matrixWorld.elements[12])
    })
    const { engine, renderer, scene } = setup({ render })
    createNode(engine, [Transform({ x: 7 }), Model({ object })])
    engine.step(0)
    engine.step(20)
    expect(render).toHaveBeenLastCalledWith(0.02, engine.context.three)
    expect(renderer.render).not.toHaveBeenCalled()
    expect(passes).toEqual([7, 7])
    expect(scene.matrixWorldAutoUpdate).toBe(true)
  })

  it('gives the graphics card time of the passes that the game names', () => {
    let time = 0
    const gl = {
      createQuery: () => ({}),
      deleteQuery: () => {},
      isContextLost: () => false,
      getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }),
      getParameter: () => false,
      beginQuery: (_: number, query: { start: number }) => void (query.start = time),
      endQuery: () => void time++,
      getQueryParameter: () => 1e6,
    }
    const renderer = { ...createRenderer(), getContext: () => gl }
    const { engine } = setup({
      renderer,
      render: (_, { renderer, scene, camera, measure }) => measure('scene', () => renderer.render(scene, camera)),
    })
    const profiler = vi.fn()
    engine.step()
    engine.measureGraphics(profiler, { passes: true })
    engine.step()
    engine.step()
    expect(renderer.render).toHaveBeenCalledTimes(3)
    expect(profiler).toHaveBeenCalledTimes(1)
    expect(profiler).toHaveBeenCalledWith({ total: 3, time: expect.any(Number), passes: new Map([['scene', 1]]) })
  })

  it('says what is being drawn to the tools that ask, and leaves the renderer alone otherwise', () => {
    const drawn: string[] = []
    let trace: DrawTrace | undefined
    const renderBufferDirect = vi.fn((..._: unknown[]) => void drawn.push(`${trace?.pass}: ${trace?.object}`))
    const renderer = { ...createRenderer(), renderBufferDirect }
    // As WebGLRenderer does, for each mesh.
    renderer.render = vi.fn((scene, camera) => scene.traverse(object => object instanceof THREE.Mesh && renderer.renderBufferDirect(camera, null, object.geometry, object.material, object, null)))
    const { engine, scene } = setup({ renderer, render: (_, { renderer, scene, camera, measure }) => measure('mirror', () => renderer.render(scene, camera)) })
    const barrel = createBox()
    barrel.name = 'barrel'
    createNode(engine, [Name({ value: 'Tank' }), Model({ object: new THREE.Group().add(createBox(), barrel) })])
    defineInstances(engine, 'creature', { geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial() })
    const hill = new THREE.Group().add(createBox())
    hill.name = 'hill'
    scene.add(createBox(), hill)

    engine.step(0)
    expect(renderer.renderBufferDirect).toBe(renderBufferDirect)
    trace = engine.context.view!.traceDraws!()
    const other = engine.context.view!.traceDraws!()
    expect([trace.pass, trace.object]).toEqual(['', ''])
    drawn.length = 0
    engine.step(16)
    expect(drawn.sort()).toEqual(['mirror: BoxGeometry', 'mirror: Tank', 'mirror: Tank/barrel', 'mirror: creature', 'mirror: hill'])
    expect([trace.pass, trace.object]).toEqual(['', ''])

    other.stop()
    other.stop()
    expect(renderer.renderBufferDirect).not.toBe(renderBufferDirect)
    trace.stop()
    expect(renderer.renderBufferDirect).toBe(renderBufferDirect)
  })

  it('draws with the current camera, and tells each new size once', () => {
    const onResize = vi.fn()
    const { engine, renderer, scene } = setup({ onResize })
    expect(engine.context.view!.width).toBe(800)
    expect(onResize).not.toHaveBeenCalled()
    engine.step(0)
    engine.step(16)
    expect(onResize.mock.calls).toEqual([[{ width: 800, height: 600, pixelRatio: 1 }]])
    renderer.setSize(400, 300)
    const other = new THREE.OrthographicCamera()
    engine.context.three!.camera = other
    engine.step(32)
    expect(onResize).toHaveBeenLastCalledWith({ width: 400, height: 300, pixelRatio: 1 })
    expect(engine.context.view!.width).toBe(400)
    expect(renderer.render).toHaveBeenLastCalledWith(scene, other)
  })
})

describe('loaders', () => {
  /** One triangle, with its data in the file. */
  function createGltf(): string {
    const positions = new Uint8Array(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer)
    const json = {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ name: 'Mech', mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${btoa(String.fromCharCode(...positions))}` }],
    }
    return `data:model/gltf+json;base64,${btoa(JSON.stringify(json))}`
  }

  it('loads a model, and frees it', async () => {
    // Node does not have it, and three.js only makes one to report progress.
    vi.stubGlobal('ProgressEvent', class {})
    const gltf = await gltfLoader.load(createGltf())
    const mesh = gltf.scene.getObjectByName('Mech') as THREE.Mesh
    expect(mesh.geometry.getAttribute('position').count).toBe(3)
    const onDispose = vi.fn()
    mesh.geometry.addEventListener('dispose', onDispose)
    ;(mesh.material as THREE.Material).addEventListener('dispose', onDispose)
    gltfLoader.unload!(gltf)
    expect(onDispose).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })
})
