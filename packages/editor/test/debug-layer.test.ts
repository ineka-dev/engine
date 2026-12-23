import type { Bounds, EngineView, Point } from '@ineka/engine'
import { createNode, Engine, Transform } from '@ineka/engine'
import { beforeEach, expect, it, vi } from 'vitest'
import { createLayers, DebugCanvas } from '../src/lib/debug-layer'

const colors = { accent: 'accent', onAccent: 'on-accent', green: 'green', orange: 'orange', red: 'red' }

interface Path { color: string, points: Point[] }

/** A canvas that remembers its lines. */
function createCanvas() {
  const paths: Path[] = []
  const areas: Bounds[] = []
  let points: Point[] = []
  const context = {
    strokeStyle: '',
    beginPath: () => void (points = []),
    moveTo: (x: number, y: number) => void points.push({ x, y }),
    lineTo: (x: number, y: number) => void points.push({ x, y }),
    stroke: () => void paths.push({ color: context.strokeStyle, points }),
    strokeRect: (x: number, y: number, width: number, height: number) => void areas.push({ x, y, width, height }),
    measureText: () => ({ width: 10 }),
    ...Object.fromEntries(['setTransform', 'clearRect', 'closePath', 'roundRect', 'fill', 'fillText', 'arc'].map(name => [name, () => {}])),
  }
  return { paths, areas, element: { style: {}, getContext: () => context } as unknown as HTMLCanvasElement }
}

/** As from a camera that looks at the ground from the side: what is far is smaller, and what is high is higher. */
function createPerspective(): EngineView {
  return {
    canvas: { getBoundingClientRect: () => ({ x: 0, y: 0, width: 800, height: 600 }) },
    width: 800,
    height: 600,
    worldToView: (x: number, y: number, height = 0) => {
      const scale = 400 / (20 - y)
      return { x: 400 + x * scale, y: 300 + (5 - height) * scale }
    },
    getBounds: () => ({ x: 10, y: 20, width: 30, height: 40 }),
    getHeight: () => 2,
  } as unknown as EngineView
}

let engine: Engine
let canvas: ReturnType<typeof createCanvas>
let debug: DebugCanvas

beforeEach(() => {
  vi.stubGlobal('window', { devicePixelRatio: 1 })
  engine = new Engine()
  engine.context.view = createPerspective()
  canvas = createCanvas()
  debug = new DebugCanvas(canvas.element, engine, colors)
})

const project = (x: number, y: number, height?: number): Point => engine.context.view!.worldToView(x, y, height)

it('lays a circle on the ground, or above it', () => {
  debug.draw([({ circle }) => {
    circle(1, 2, 5, 'low')
    circle(1, 2, 5, 'high', 3)
  }], [], [])
  for (const [index, height] of [0, 3].entries()) {
    const { points } = canvas.paths[index]
    expect(points.length).toBeGreaterThan(20)
    for (const [i, point] of points.entries()) {
      const angle = i / points.length * Math.PI * 2
      const { x, y } = project(1 + Math.cos(angle) * 5, 2 + Math.sin(angle) * 5, height)
      expect(point.x).toBeCloseTo(x)
      expect(point.y).toBeCloseTo(y)
    }
  }
})

it('draws lines and rectangles at a height', () => {
  debug.draw([({ line, rect }) => {
    line(0, 0, 4, 0)
    line(0, 0, 0, 0, 'pole', 0, 6)
    rect(0, 0, 2, 2, 'roof', 6)
  }], [], [])
  expect(canvas.paths).toEqual([
    { color: 'green', points: [project(0, 0), project(4, 0)] },
    { color: 'pole', points: [project(0, 0), project(0, 0, 6)] },
    { color: 'roof', points: [project(-1, -1, 6), project(1, -1, 6), project(1, 1, 6), project(-1, 1, 6)] },
  ])
})

it('points the axes of a node where they go in the world', () => {
  const node = createNode(engine, [Transform({ x: 3, y: -10, rotation: Math.PI / 2 })])
  engine.step()
  debug.draw([], [node], [])
  const [red, green] = canvas.paths.filter(({ color }) => color === 'red' || color === 'green')
  const origin = project(3, -10, 2)
  // Its x goes to the +y of the world, towards the camera: lower on the screen, and shorter than its y.
  expect(red.points[0]).toEqual(origin)
  expect(red.points[1].y).toBeGreaterThan(origin.y)
  expect(green.points[1].x).toBeCloseTo(origin.x - 20, 1)
  expect(green.points[1].y).toBeCloseTo(origin.y)
  const length = Math.hypot(red.points[1].x - origin.x, red.points[1].y - origin.y)
  expect(length).toBeGreaterThan(1)
  expect(length).toBeLessThan(20)
})

it('shows the bounds of a node as they are on screen, and its origin with the same size everywhere', () => {
  createNode(engine, [Transform({ x: 3, y: -10 })])
  engine.step()
  const { Bounds, Origins } = createLayers(colors)
  debug.draw([Bounds, Origins], [], [])
  expect(canvas.areas).toEqual([{ x: 10, y: 20, width: 30, height: 40 }])
  const [{ points: [start, end] }] = canvas.paths
  expect(end.x - start.x).toBeCloseTo(8)
  expect(start.y).toBeCloseTo(project(3, -10, 2).y)
})
