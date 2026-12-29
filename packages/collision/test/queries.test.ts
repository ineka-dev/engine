import type { NodeId } from '@ineka/engine'
import { addChild, createNode, destroyNode, Engine, Transform } from '@ineka/engine'
import { beforeEach, describe, expect, it } from 'vitest'
import { Collider, collisionPlugin, isTouching, moveAndSlide, queryArea, queryPoint, raycast } from '../src'

let engine: Engine
let now: number

beforeEach(() => {
  engine = new Engine().use(collisionPlugin())
  now = 0
  engine.step(now)
})

function step(): void {
  engine.step(now += 1000 / 60)
}

function box(x: number, y: number, width: number, height: number, more: Parameters<typeof Collider>[0] = {}, rotation = 0): NodeId {
  return createNode(engine, [Transform({ x, y, rotation }), Collider({ width, height, ...more })])
}

describe('searches', () => {
  it('find nodes at a point or in an area, before the first step too', () => {
    const wide = box(0, 0, 100, 10)
    const tilted = box(0, 100, 100, 10, {}, Math.PI / 4)
    const zone = box(0, 0, 10, 10, { isSensor: true, layer: 2 })
    expect(queryPoint(engine, 45, 4)).toEqual([wide])
    expect(queryPoint(engine, 30, 130)).toEqual([tilted])
    expect(queryPoint(engine, 30, 100)).toEqual([])
    expect(queryPoint(engine, 0, 0, { includeSensors: true }).toSorted()).toEqual([wide, zone])
    expect(queryPoint(engine, 0, 0, { includeSensors: true, mask: 2 })).toEqual([zone])
    expect(queryArea(engine, { x: 0, y: 50, width: 80, height: 95 }).toSorted()).toEqual([wide, tilted])
    expect(queryArea(engine, { x: 60, y: 15, radius: 14 })).toEqual([])
    expect(queryArea(engine, { x: 60, y: 15, radius: 15 })).toEqual([wide])
    expect(queryArea(engine, { x: 0, y: 0, width: 1000, height: 1000 }, { ignore: wide })).toEqual([tilted])
    expect(queryArea(engine, { x: 0, y: 0, width: 1000, height: 1000 }, { ignore: [wide, tilted] })).toEqual([])
    destroyNode(engine, wide)
    expect(queryPoint(engine, 45, 4)).toEqual([])
  })

  it('cast a ray to the closest node', () => {
    const wall = box(100, 0, 20, 200)
    const ball = createNode(engine, [Transform({ x: 50 }), Collider({ radius: 10 })])
    box(20, 0, 10, 10, { isSensor: true })
    const start = box(0, 0, 10, 10)
    expect(raycast(engine, 0, 0, 1000, 0)).toEqual({ node: ball, x: 40, y: 0, normalX: -1, normalY: 0, distance: 40 })
    expect(raycast(engine, 0, 0, 1000, 0, { ignore: ball })).toMatchObject({ node: wall, distance: 90 })
    expect(raycast(engine, 0, 0, 1000, 0, { ignore: [ball, wall] })).toBeNull()
    expect(raycast(engine, 0, 0, 1000, 0, { ignore: node => node === ball })).toMatchObject({ node: wall })
    // Called only for what the other options let through.
    const asked: number[] = []
    raycast(engine, 0, 0, 1000, 0, { ignore: node => asked.push(node) > 0 })
    expect(asked.toSorted()).toEqual([wall, ball, start].toSorted())
    expect(raycast(engine, 50, 50, 50, -50)).toMatchObject({ node: ball, y: 10, normalY: 1 })
    expect(raycast(engine, 0, 0, 39, 0)).toBeNull()
    expect(raycast(engine, 0, 0, 0, 0)).toBeNull()
    expect(raycast(engine, -100, 0, 0, 0)?.node).toBe(start)
  })
})

describe('moveAndSlide', () => {
  it('stops at a thin wall at any speed, and touches it', () => {
    const player = box(0, 0, 10, 10)
    const wall = box(500, 0, 1, 100)
    const move = moveAndSlide(engine, player, 100000, 0)
    expect(move.x).toBeCloseTo(494.55, 2)
    expect(move).toMatchObject({ onWall: true, onFloor: false, onCeiling: false, hits: [{ node: wall, normalX: -1 }] })
    step()
    expect(isTouching(engine, player, wall)).toBe(true)
  })

  it('walks on a row of tiles without catching on their sides, and stays at the same height', () => {
    for (let i = 0; i < 40; i++)
      box(i * 16, 100, 16, 16)
    const player = box(0, 80, 12, 20)
    const { data } = engine.get(Transform)
    const heights = new Set<number>()
    for (let i = 0; i < 300; i++) {
      const move = moveAndSlide(engine, player, 1.7, 3)
      step()
      if (i > 5) {
        expect(move.onFloor).toBe(true)
        expect(move.x).toBeCloseTo(1.7, 3)
        heights.add(Math.round(data.y[player] * 100) / 100)
      }
    }
    expect([...heights]).toEqual([82.05])
  })

  it('slides along a slope and stops in a corner', () => {
    box(0, 100, 400, 20, {}, Math.PI / 6)
    const ball = createNode(engine, [Transform(), Collider({ radius: 10 })])
    const move = moveAndSlide(engine, ball, 0, 200)
    expect(move.onFloor).toBe(true)
    expect(move.x).toBeGreaterThan(20)
    expect(move.y / move.x).toBeGreaterThan(Math.tan(Math.PI / 6))

    box(1000, 100, 400, 20)
    box(1100, 0, 20, 400)
    const player = box(1000, 0, 20, 20)
    const corner = moveAndSlide(engine, player, 500, 500)
    expect(corner).toMatchObject({ onFloor: true, onWall: true })
    expect([corner.x, corner.y].map(value => Math.round(value))).toEqual([80, 80])
  })

  it('is pushed out by what has moved into it', () => {
    const player = box(0, 0, 10, 10)
    const lift = box(0, 20, 50, 10)
    engine.get(Transform).data.y[lift] = 7
    step()
    const move = moveAndSlide(engine, player, 0, 0)
    expect(move.y).toBeCloseTo(-2.95, 3)
    expect(move.onFloor).toBe(true)
  })

  it('goes through sensors and other layers, and works in world units under a parent', () => {
    box(30, 0, 5, 50, { isSensor: true })
    box(40, 0, 5, 50, { layer: 2 })
    const wall = box(60, 0, 10, 50)
    const parent = createNode(engine, [Transform({ x: -10, rotation: Math.PI / 2, scaleX: 2, scaleY: 2 })])
    const child = createNode(engine, [Transform({ y: -5 }), Collider({ width: 5, height: 5, mask: 1 })])
    addChild(engine, parent, child)
    step()
    const move = moveAndSlide(engine, child, 200, 0)
    expect(move.hits[0].node).toBe(wall)
    expect(move.x).toBeCloseTo(50.05, 2)
    engine.updateWorldTransforms()
    expect(engine.get(Transform).data.worldX[child]).toBeCloseTo(50.05, 2)
  })

  it('says what is missing', () => {
    expect(() => moveAndSlide(engine, createNode(engine, [Transform()]), 1, 0)).toThrow('Collider')
  })
})
