import type { CameraView, DebugDraw, EngineView } from '@ineka/engine'
import { addChild, addTrait, createNode, destroyNode, Engine, getNodeRef, NO_NODE, removeTrait, Transform } from '@ineka/engine'
import { expect, it, vi } from 'vitest'
import { activateCamera, Camera, cameraPlugin, getActiveCamera, getVisibleArea, shakeCamera, snapCamera } from '../src'

/** A view of 800 x 600 that remembers what it was asked to show. Without rotation. */
function createView(): EngineView & { camera: CameraView | null } {
  const [width, height] = [800, 600]
  return {
    canvas: null as unknown as HTMLCanvasElement,
    width,
    height,
    camera: null,
    worldToView: (x, y) => ({ x, y }),
    viewToWorld(x, y) {
      const camera = this.camera
      return camera ? { x: camera.x + (x - width / 2) / camera.zoom, y: camera.y + (y - height / 2) / camera.zoom } : { x, y }
    },
    getBounds: () => null,
    setCamera(camera) {
      this.camera = camera
    },
  }
}

function setup(): { engine: Engine, view: ReturnType<typeof createView>, frame: (ms?: number) => void } {
  const engine = new Engine().use(cameraPlugin())
  const view = createView()
  engine.context.view = view
  let now = 0
  return { engine, view, frame: (ms = 1000 / 60) => engine.step(now += ms) }
}

it('shows what is at its position, and the default view without a camera', () => {
  const { engine, view, frame } = setup()
  const camera = createNode(engine, [Camera({ zoom: 2 }), Transform({ x: 100, y: 50, rotation: 1 })])
  frame()
  expect(view.camera).toEqual({ x: 100, y: 50, zoom: 2, rotation: 1 })
  destroyNode(engine, camera)
  frame()
  expect(view.camera).toBeNull()
})

it('leaves a view set by the game alone when there is no camera', () => {
  const { view, frame } = setup()
  view.setCamera({ x: 1, y: 2, zoom: 1, rotation: 0 })
  frame()
  expect(view.camera).toMatchObject({ x: 1, y: 2 })
})

it('starts on its target, then follows it and stays there once it is destroyed', () => {
  const { engine, view, frame } = setup()
  const player = createNode(engine, [Transform({ x: 500, y: 300 })])
  const camera = createNode(engine, [Camera({ target: getNodeRef(engine, player), smoothing: 0.5, offsetY: -50 })])
  frame()
  expect(view.camera).toMatchObject({ x: 500, y: 250 })

  engine.get(Transform).data.x[player] = 600
  frame(100)
  expect(view.camera!.x).toBeGreaterThan(500)
  expect(view.camera!.x).toBeLessThan(600)
  expect(engine.get(Transform).data.x[camera]).toBeCloseTo(view.camera!.x, 3)

  const { x } = view.camera!
  destroyNode(engine, player)
  createNode(engine, [Transform({ x: -9000 })])
  frame()
  expect(view.camera!.x).toBeCloseTo(x, 3)
})

it('is as late at any refresh rate', () => {
  const positions = [1, 4, 25].map((count) => {
    const { engine, view, frame } = setup()
    const player = createNode(engine, [Transform()])
    createNode(engine, [Camera({ target: getNodeRef(engine, player), smoothing: 0.1 })])
    frame()
    engine.get(Transform).data.x[player] = 100
    for (let i = 0; i < count; i++)
      frame(100 / count)
    return view.camera!.x
  })
  // Half the way after 0.1 seconds.
  positions.forEach(x => expect(x).toBeCloseTo(50, 2))
})

it('follows the smoothed position of what moves in fixed steps', () => {
  const { engine, view, frame } = setup()
  const player = createNode(engine, [Transform()])
  createNode(engine, [Camera({ target: getNodeRef(engine, player) })])
  engine.addSystem('fixed-step', () => {
    engine.get(Transform).data.x[player] += 10
  })
  const xs: number[] = []
  for (let i = 0; i < 30; i++) {
    frame(1000 / 144)
    xs.push(view.camera!.x)
  }
  const moves = xs.slice(5).map((x, i) => x - xs[i + 4])
  moves.forEach(move => expect(move).toBeCloseTo(10 * 60 / 144, 3))
})

it('shows a camera moved by the game smoothly, without changing its position', () => {
  const { engine, view, frame } = setup()
  const camera = createNode(engine, [Camera({ bounds: { x: -500, y: -500, width: 1050, height: 5000 } }), Transform()])
  engine.addSystem('fixed-step', () => {
    engine.get(Transform).data.x[camera] += 10
  })
  frame()
  frame(25)
  const { data } = engine.get(Transform)
  expect(data.x[camera]).toBe(10)
  expect(view.camera!.x).toBeCloseTo(5)
  for (let i = 0; i < 60; i++)
    frame()
  // The view stops at the edge, and the camera does not go on without it.
  expect(view.camera!.x).toBeCloseTo(150)
  expect(data.x[camera]).toBeLessThanOrEqual(160)
})

it('does not move while the target is in the dead zone', () => {
  const { engine, view, frame } = setup()
  const player = createNode(engine, [Transform()])
  createNode(engine, [Camera({ target: getNodeRef(engine, player), deadZoneWidth: 100, deadZoneHeight: 20 })])
  frame()
  const { data } = engine.get(Transform)
  data.x[player] = 50
  frame()
  expect(view.camera!.x).toBe(0)
  data.x[player] = 60
  data.y[player] = -30
  frame()
  expect(view.camera).toMatchObject({ x: 10, y: -20 })
})

it('keeps the view in the bounds, with zoom, rotation and a small level', () => {
  const { engine, view, frame } = setup()
  const camera = createNode(engine, [Camera({ bounds: { x: 0, y: 0, width: 2000, height: 1000 } }), Transform()])
  const { data } = engine.get(Transform)
  frame()
  expect(view.camera).toMatchObject({ x: 400, y: 300 })
  data.x[camera] = 9999
  engine.get(Camera).data.zoom[camera] = 2
  frame()
  expect(view.camera!.x).toBe(1800)

  data.x[camera] = 0
  data.rotation[camera] = Math.PI / 2
  engine.get(Camera).data.zoom[camera] = 1
  frame()
  expect(view.camera!.x).toBeCloseTo(300)

  data.rotation[camera] = 0
  engine.get(Camera).data.bounds[camera] = { x: 100, y: 0, width: 300, height: 1000 }
  frame()
  expect(view.camera!.x).toBe(250)
})

it('uses the last active camera, and comes back to the other one on its target', () => {
  const { engine, view, frame } = setup()
  expect(getActiveCamera(engine)).toBe(NO_NODE)
  const player = createNode(engine, [Transform({ x: 1 })])
  const main = createNode(engine, [Camera({ target: getNodeRef(engine, player), smoothing: 1 })])
  frame()
  const boss = createNode(engine, [Camera(), Transform({ x: 2000 })])
  frame()
  expect(view.camera!.x).toBe(2000)

  engine.get(Transform).data.x[player] = 700
  engine.get(Camera).data.active[boss] = 0
  frame()
  expect(getActiveCamera(engine)).toBe(main)
  expect(view.camera!.x).toBe(700)

  activateCamera(engine, boss)
  frame()
  expect(view.camera!.x).toBe(2000)
  destroyNode(engine, boss)
  frame()
  expect(view.camera).toBeNull()
})

it('goes to its target at once after snapCamera', () => {
  const { engine, view, frame } = setup()
  const player = createNode(engine, [Transform()])
  createNode(engine, [Camera({ target: getNodeRef(engine, player), smoothing: 1, deadZoneWidth: 50 })])
  frame()
  engine.get(Transform).data.x[player] = 5000
  snapCamera(engine)
  frame()
  expect(view.camera!.x).toBe(5000)
})

it('moves its children with it, in the same frame', () => {
  const { engine, frame } = setup()
  const player = createNode(engine, [Transform()])
  const camera = createNode(engine, [Camera({ target: getNodeRef(engine, player) })])
  const child = createNode(engine, [Transform({ x: 5 })])
  addChild(engine, camera, child)
  frame()
  engine.get(Transform).data.x[player] = 100
  let shown = 0
  engine.addSystem('render', () => {
    shown = engine.get(Transform).data.worldX[child]
  })
  frame()
  expect(shown).toBe(105)
})

it('follows a target from inside another node', () => {
  const { engine, view, frame } = setup()
  const group = createNode(engine, [Transform({ x: 100, scaleX: 2 })])
  const player = createNode(engine, [Transform({ x: 300 })])
  const camera = createNode(engine, [Camera({ target: getNodeRef(engine, player) })])
  addChild(engine, group, camera)
  frame()
  frame()
  expect(view.camera!.x).toBe(300)
  expect(engine.get(Transform).data.x[camera]).toBe(100)
})

it('shakes the view for a while, but not the camera', () => {
  const { engine, view, frame } = setup()
  const camera = createNode(engine, [Camera({ zoom: 2 }), Transform({ x: 100 })])
  frame()
  shakeCamera(engine, { strength: 10, duration: 0.2, rotation: 0.1 })
  shakeCamera(engine, { strength: 1, duration: 5 })
  const offsets: number[] = []
  for (let i = 0; i < 10; i++) {
    frame()
    offsets.push(Math.abs(view.camera!.x - 100))
    expect(engine.get(Transform).data.x[camera]).toBe(100)
  }
  expect(Math.max(...offsets)).toBeGreaterThan(0.5)
  expect(Math.max(...offsets)).toBeLessThanOrEqual(5)
  for (let i = 0; i < 5; i++)
    frame()
  expect(view.camera).toMatchObject({ x: 100, rotation: 0 })
})

it('stays still while the engine is paused', () => {
  const { engine, view, frame } = setup()
  const player = createNode(engine, [Transform()])
  createNode(engine, [Camera({ target: getNodeRef(engine, player), smoothing: 0.1 })])
  frame()
  engine.get(Transform).data.x[player] = 100
  frame()
  const { x } = view.camera!
  engine.pause()
  frame(500)
  expect(view.camera!.x).toBeCloseTo(x, 4)
})

it('gives the part of the world in the view', () => {
  const { engine, frame } = setup()
  expect(getVisibleArea(new Engine())).toBeNull()
  frame()
  expect(getVisibleArea(engine)).toEqual({ x: 0, y: 0, width: 800, height: 600 })
  createNode(engine, [Camera({ zoom: 2 }), Transform({ x: 1000, y: 1000 })])
  frame()
  expect(getVisibleArea(engine)).toEqual({ x: 800, y: 850, width: 400, height: 300 })
})

it('works without a renderer, without Transform and after an odd zoom', () => {
  const { engine, view, frame } = setup()
  const camera = createNode(engine, [Camera({ zoom: 0 })])
  frame()
  expect(view.camera!.zoom).toBeGreaterThan(0)
  delete engine.context.view
  frame()
  engine.context.view = view
  removeTrait(engine, camera, Transform)
  frame()
  expect(getActiveCamera(engine)).toBe(NO_NODE)
  addTrait(engine, camera, Transform, { x: 3 })
  frame()
  expect(view.camera!.x).toBe(3)
})

it('draws its bounds and its dead zone in a debug layer', () => {
  const { engine, frame } = setup()
  createNode(engine, [Camera({ bounds: { x: 0, y: 0, width: 2000, height: 1000 }, deadZoneWidth: 100, deadZoneHeight: 50 })])
  frame()
  const rect = vi.fn()
  engine.debugLayers.get('Camera')!({ engine, rect } as unknown as DebugDraw)
  expect(rect.mock.calls).toEqual([[1000, 500, 2000, 1000], [400, 300, 100, 50]])
})

it('is removed with the plugin, and finds the cameras again', () => {
  const { engine, view, frame } = setup()
  const camera = createNode(engine, [Camera(), Transform({ x: 50 })])
  frame()
  engine.uninstall('camera')
  expect(view.camera).toBeNull()
  expect(engine.debugLayers.size).toBe(0)
  expect(getActiveCamera(engine)).toBe(NO_NODE)
  shakeCamera(engine)
  snapCamera(engine)
  frame()
  expect(view.camera).toBeNull()

  engine.use(cameraPlugin())
  frame()
  expect(getActiveCamera(engine)).toBe(camera)
  expect(view.camera!.x).toBe(50)
  engine.destroy()
  expect(view.camera).toBeNull()
})
