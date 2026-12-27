import type { NodeId, Point } from '@ineka/engine'
import type { Outline } from '../src'
import { createNode, destroyNode, Engine, Transform } from '@ineka/engine'
import { expect, it, vi } from 'vitest'
import { Collider, collisionPlugin, forEachContactStarted, isTouching, moveAndSlide, queryArea, queryPoint, raycast } from '../src'
import { createManifold } from '../src/manifold'
import { collide, sweep } from '../src/narrow'
import { cutOutline, getLoops } from '../src/outline'
import { Shapes } from '../src/Shapes'

/** The same numbers at each run. */
function createRandom(seed: number): (min: number, max: number) => number {
  let state = seed
  return (min, max) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return min + state / 2 ** 32 * (max - min)
  }
}
type Random = ReturnType<typeof createRandom>

/** A rock with dents, around a place. */
function createRock(random: Random, x = 0, y = 0, size = 60): Point[] {
  const count = Math.floor(random(3, 24))
  const points = Array.from({ length: count }, (_, i) => {
    const angle = (i + random(0, 0.7)) / count * Math.PI * 2
    const radius = size * random(0.35, 1)
    return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius }
  })
  return random(0, 1) < 0.5 ? points : points.reverse()
}

/** Also with a hole, and with something in that hole. */
function createOutline(random: Random): Outline {
  const kind = random(0, 1)
  if (kind < 0.5)
    return createRock(random)
  // Its corners are at least at 35, so what is around the middle is inside of it.
  const outer = Array.from({ length: 12 }, (_, i) => {
    const [angle, radius] = [i / 12 * Math.PI * 2, random(45, 90)]
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  })
  const hole = createRock(random, 0, 0, 40)
  if (kind < 0.8)
    return [hole, outer]
  return [outer, createRock(random, 20, 0, 14), createRock(random, -20, 5, 14), createRock(random, 0, 26, 7)]
}

const L_SHAPE = [{ x: 0, y: -100 }, { x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 20 }, { x: -20, y: 20 }, { x: -20, y: -100 }]

/** The slow and simple way: how far a point is from what is solid, less than 0 inside. */
function getDistance(loops: readonly (readonly Point[])[], x: number, y: number): number {
  let [isIn, least] = [false, Number.POSITIVE_INFINITY]
  for (const loop of loops) {
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length]
      const part = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1)))
      least = Math.min(least, Math.hypot(a.x + (b.x - a.x) * part - x, a.y + (b.y - a.y) * part - y))
      if ((a.y > y) !== (b.y > y) && x < a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x))
        isIn = !isIn
    })
  }
  return isIn ? -least : least
}

/** Puts an outline in the shapes as a node does, and gives its loops where they are in the world. */
function start(outline: Outline, transform: Parameters<typeof Transform>[0] = {}): { shapes: Shapes, loops: Point[][], node: NodeId } {
  const engine = new Engine({ initialCapacity: 4 })
  const node = createNode(engine, [Transform(transform), Collider({ outline })])
  const shapes = new Shapes(engine)
  shapes.readLocal(node)
  const { x = 0, y = 0, rotation = 0, scaleX = 1, scaleY = 1 } = transform
  const loops = getLoops(outline).map(loop => loop.map(point => ({
    x: x + point.x * scaleX * Math.cos(rotation) - point.y * scaleY * Math.sin(rotation),
    y: y + point.x * scaleX * Math.sin(rotation) + point.y * scaleY * Math.cos(rotation),
  })))
  return { shapes, loops, node }
}

it('cuts any outline in convex pieces that cover it', () => {
  const random = createRandom(1)
  for (let i = 0; i < 400; i++) {
    const outline = createOutline(random)
    const { x, y, corners, starts, next, crossing } = cutOutline(outline)!
    expect(crossing).toBeNull()
    const loops = getLoops(outline)
    let area = 0
    const edges = new Set<number>()
    for (let piece = 0; piece < starts.length - 1; piece++) {
      const ids = [...corners.slice(starts[piece], starts[piece + 1])]
      ids.forEach((id, k) => {
        const [b, c] = [ids[(k + 1) % ids.length], ids[(k + 2) % ids.length]]
        area += (x[id] * y[b] - x[b] * y[id]) / 2
        expect((x[b] - x[id]) * (y[c] - y[b]) - (y[b] - y[id]) * (x[c] - x[b])).toBeGreaterThan(-1e-6)
        if (next[id] === b)
          edges.add(id)
      })
    }
    // Each edge belongs to a piece, or nothing would stop at it.
    expect(edges.size).toBe(x.length)
    let expected = 0
    for (const loop of loops) {
      const own = Math.abs(loop.reduce((sum, a, k) => sum + a.x * loop[(k + 1) % loop.length].y - loop[(k + 1) % loop.length].x * a.y, 0)) / 2
      const depth = loops.filter(other => other !== loop && getDistance([other], loop[0].x, loop[0].y) < 0).length
      expected += depth % 2 ? -own : own
    }
    expect(area).toBeCloseTo(expected, 4)
  }
})

it('leaves out points that change nothing, and survives bad ones', () => {
  const square = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 15 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 0, y: 0 }]
  expect(cutOutline(square)!.x).toHaveLength(4)
  for (const bad of [[], [[]], [{ x: 1, y: 1 }], [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 9, y: 9 }], [{ x: Number.NaN, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]])
    expect(cutOutline(bad)).toBeNull()
  // It crosses itself: the result makes no sense, but it ends.
  expect(cutOutline([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }])).toBeDefined()
})

it('finds the outlines whose lines cross', () => {
  const random = createRandom(6)
  const cross = (a: Point, b: Point, c: Point): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  let count = 0
  for (let i = 0; i < 600; i++) {
    const loops = [createRock(random), createRock(random, random(-120, 120), random(-60, 60), random(5, 60))]
    // Some cross themselves.
    if (i % 5 === 0)
      loops[0].splice(1, 0, loops[0].splice(Math.floor(random(2, loops[0].length)), 1)[0])
    const sides = loops.flatMap(loop => loop.map((a, k) => [a, loop[(k + 1) % loop.length]]))
    const isCrossing = sides.some(([a, b]) => sides.some(([c, d]) => cross(a, b, c) * cross(a, b, d) < -1e-6 && cross(c, d, a) * cross(c, d, b) < -1e-6))
    const { crossing } = cutOutline(loops)!
    expect(crossing !== null).toBe(isCrossing)
    if (crossing) {
      count++
      expect(Math.abs(getDistance(loops, crossing.x, crossing.y))).toBeLessThan(1e-6)
    }
  }
  expect(count).toBeGreaterThan(100)
  expect(count).toBeLessThan(500)
})

it('takes loops that touch, from any corner, and tells when they overlap', () => {
  const box = (left: number, top: number, right: number, bottom: number): Point[] => [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }]
  const getArea = ({ x, y, corners, starts }: NonNullable<ReturnType<typeof cutOutline>>): number => Array.from(starts.slice(1)).reduce((sum, end, piece) => {
    const ids = [...corners.slice(starts[piece], end)]
    return sum + ids.reduce((part, a, k) => part + x[a] * y[ids[(k + 1) % ids.length]] - x[ids[(k + 1) % ids.length]] * y[a], 0) / 2
  }, 0)
  for (const [other, area] of [
    [box(10, 0, 20, 10), 200],
    [box(-10, 0, 0, 10), 200],
    [box(0, 10, 10, 20), 200],
    [box(10, 10, 20, 20), 200],
    [box(10, 2, 20, 30), 380],
    // A notch: a hole that shares a side.
    [box(0, 2, 5, 8), 70],
    // These overlap, on the same lines.
    [box(5, 0, 15, 10), null],
    [box(-5, 0, 5, 10), null],
    [box(0, 5, 10, 15), null],
  ] as const) {
    for (let from = 0; from < 16; from++) {
      const turned = [box(0, 0, 10, 10), other].map((loop, i) => {
        const start = i === 0 ? from % 4 : from >> 2
        return [...loop.slice(start), ...loop.slice(0, start)]
      })
      for (const loops of [turned, [...turned].reverse()]) {
        const cut = cutOutline(loops)!
        expect(cut.crossing === null).toBe(area !== null)
        if (area !== null)
          expect(getArea(cut)).toBeCloseTo(area, 9)
      }
    }
  }
})

it('touches circles where they are, on the right side', () => {
  const random = createRandom(2)
  const manifold = createManifold()
  let count = 0
  for (let i = 0; i < 300; i++) {
    const outline = createOutline(random)
    const isPlain = i % 2 === 0
    const { shapes, loops, node } = start(outline, isPlain ? {} : { x: random(-50, 50), y: random(-50, 50), rotation: random(-3, 3), scaleX: random(0, 1) < 0.5 ? -1.5 : 1, scaleY: random(0.5, 1.5) })
    for (let j = 0; j < 60; j++) {
      const [x, y, radius] = [random(-130, 130), random(-130, 130), random(1, 25)]
      shapes.set(shapes.scratch, x, y, 0, 0, radius, 0)
      const distance = getDistance(loops, x, y)
      const isHit = collide(shapes, shapes.scratch, node, manifold)
      if (Math.abs(distance - radius) > 0.01)
        expect(isHit).toBe(distance < radius)
      if (!isHit)
        continue
      count++
      expect(Math.hypot(manifold.normalX, manifold.normalY)).toBeCloseTo(1, 9)
      expect(manifold.depth).toBeCloseTo(radius - distance, 3)
      // The way out starts at the closest place of the outline.
      expect(Math.abs(getDistance(loops, x - manifold.normalX * distance, y - manifold.normalY * distance))).toBeLessThan(0.01)
      const { normalX, normalY } = manifold
      expect(collide(shapes, node, shapes.scratch, manifold)).toBe(true)
      expect([manifold.normalX, manifold.normalY]).toEqual([-normalX, -normalY])
    }
  }
  expect(count).toBeGreaterThan(3000)
})

/** The slow way: whether a box has a part in common with what is solid. */
function touchesBox(loops: Point[][], corners: Point[]): boolean {
  const cross = (a: Point, b: Point, c: Point): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  if (corners.some(({ x, y }) => getDistance(loops, x, y) < 0) || loops.some(loop => loop.some(({ x, y }) => getDistance([corners], x, y) < 0)))
    return true
  return loops.some(loop => loop.some((a, i) => corners.some((c, k) => {
    const [b, d] = [loop[(i + 1) % loop.length], corners[(k + 1) % 4]]
    return (cross(a, b, c) > 0) !== (cross(a, b, d) > 0) && (cross(c, d, a) > 0) !== (cross(c, d, b) > 0)
  })))
}

function getCorners(x: number, y: number, halfWidth: number, halfHeight: number, rotation: number): Point[] {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ({
    x: x + u * halfWidth * Math.cos(rotation) - v * halfHeight * Math.sin(rotation),
    y: y + u * halfWidth * Math.sin(rotation) + v * halfHeight * Math.cos(rotation),
  }))
}

it('touches boxes where they are, and tells the way out', () => {
  const random = createRandom(3)
  const manifold = createManifold()
  let [count, shallow, solved] = [0, 0, 0]
  for (let i = 0; i < 300; i++) {
    const outline = createOutline(random)
    const isPlain = i % 2 === 0
    const { shapes, loops, node } = start(outline, isPlain ? {} : { x: random(-50, 50), y: random(-50, 50), rotation: random(-3, 3), scaleX: random(0, 1) < 0.5 ? -1.5 : 1, scaleY: random(0.5, 1.5) })
    for (let j = 0; j < 60; j++) {
      const [x, y, halfWidth, halfHeight, rotation] = [random(-130, 130), random(-130, 130), random(1, 20), random(1, 20), random(0, 1) < 0.3 ? 0 : random(-3, 3)]
      shapes.set(shapes.scratch, x, y, halfWidth, halfHeight, 0, rotation)
      const isHit = collide(shapes, shapes.scratch, node, manifold)
      const [bigger, smaller] = [0.01, -0.01].map(more => touchesBox(loops, getCorners(x, y, halfWidth + more, halfHeight + more, rotation)))
      if (bigger === smaller)
        expect(isHit).toBe(bigger)
      if (!isHit)
        continue
      count++
      for (const surface of [manifold, ...manifold.others.slice(0, manifold.otherCount)]) {
        expect(Math.hypot(surface.normalX, surface.normalY)).toBeCloseTo(1, 9)
        expect(surface.pointCount).toBeGreaterThan(0)
      }
      // A few pushes get out what is not in the middle of it.
      if (manifold.depth > 3)
        continue
      shallow++
      for (let push = 0; push < 12 && collide(shapes, shapes.scratch, node, manifold); push++) {
        shapes.x[shapes.scratch] += manifold.normalX * (manifold.depth + 1e-3)
        shapes.y[shapes.scratch] += manifold.normalY * (manifold.depth + 1e-3)
      }
      const isOut = Math.hypot(shapes.x[shapes.scratch] - x, shapes.y[shapes.scratch] - y) < 12 && !collide(shapes, shapes.scratch, node, manifold)
      // Some do not fit there, whatever the way.
      const isFree = (angle: number, distance: number): boolean =>
        !touchesBox(loops, getCorners(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, halfWidth, halfHeight, rotation))
      if (isOut)
        solved++
      else if (!Array.from({ length: 32 * 12 }, (_, k) => isFree(k % 32 / 32 * Math.PI * 2, 1 + Math.floor(k / 32))).includes(true))
        shallow--
    }
  }
  expect(count).toBeGreaterThan(3000)
  expect(shallow).toBeGreaterThan(300)
  expect(solved / shallow).toBeGreaterThan(0.98)
})

it('stops what moves at the first thing in its way', () => {
  const random = createRandom(4)
  const hit = { time: 0, normalX: 0, normalY: 0 }
  let [hits, misses] = [0, 0]
  for (let i = 0; i < 120; i++) {
    const { shapes, loops, node } = start(createOutline(random), { rotation: random(-3, 3), scaleX: random(0, 1) < 0.3 ? -1 : 1 })
    for (let j = 0; j < 20; j++) {
      const [x, y, dx, dy] = [random(-150, 150), random(-150, 150), random(-200, 200), random(-200, 200)]
      const [radius, halfWidth, halfHeight, rotation] = [j % 3 === 0 ? random(1, 15) : 0, random(1, 15), random(1, 15), random(-3, 3)]
      const isRay = j % 3 === 1
      const touches = (time: number, more: number): boolean => {
        const [atX, atY] = [x + dx * time, y + dy * time]
        if (radius > 0 || isRay)
          return getDistance(loops, atX, atY) < radius + more
        return touchesBox(loops, getCorners(atX, atY, halfWidth + more, halfHeight + more, rotation))
      }
      if (touches(0, 0.2))
        continue
      if (radius > 0)
        shapes.set(shapes.scratch, x, y, 0, 0, radius, 0)
      else
        shapes.set(shapes.scratch, x, y, isRay ? 0 : halfWidth, isRay ? 0 : halfHeight, 0, isRay ? 0 : rotation)
      const isHit = sweep(shapes, shapes.scratch, dx, dy, node, isRay ? 0 : 0.1, hit)
      let first = Number.POSITIVE_INFINITY
      for (let step = 1; step <= 60 && first > 1; step++)
        first = touches(step / 60, isRay ? 0 : -0.12) ? step / 60 : first
      if (isHit) {
        hits++
        expect(Math.hypot(hit.normalX, hit.normalY)).toBeCloseTo(1, 6)
        expect(hit.normalX * dx + hit.normalY * dy).toBeLessThan(0)
        // It touches there, and not before.
        expect(touches(hit.time, 0.05)).toBe(true)
        expect(first).toBeGreaterThan(hit.time - 1e-3)
      }
      else {
        misses++
        expect(first).toBe(Number.POSITIVE_INFINITY)
      }
    }
  }
  expect(hits).toBeGreaterThan(300)
  expect(misses).toBeGreaterThan(200)
})

it('never lets a character in, whatever it does', () => {
  const random = createRandom(5)
  for (let i = 0; i < 40; i++) {
    const engine = new Engine().use(collisionPlugin())
    const outline = createOutline(random)
    createNode(engine, [Transform(), Collider({ outline })])
    const isRound = i % 2 === 0
    const [radius, half] = [random(2, 8), random(2, 8)]
    let [x, y] = [110, 0]
    if (Array.isArray(outline[0]))
      [x, y] = i % 4 < 2 ? [110, 0] : [0, 0]
    const loops = getLoops(outline)
    const depth = (): number => isRound
      ? radius - getDistance(loops, x, y)
      : Math.max(...getCorners(x, y, half, half, 0).map(corner => -getDistance(loops, corner.x, corner.y)))
    if (depth() > 0)
      continue
    const node = createNode(engine, [Transform({ x, y }), isRound ? Collider({ radius }) : Collider({ width: half * 2, height: half * 2 })])
    let [dx, dy, moved] = [0, 0, 0]
    for (let step = 0; step < 600; step++) {
      if (step % 20 === 0) {
        // Often towards the middle, so that it is pressed on something.
        const angle = random(0, 1) < 0.5 ? Math.atan2(-y, -x) + random(-0.5, 0.5) : random(-4, 4)
        const speed = random(0, 1) < 0.1 ? 60 : random(0.5, 6)
        ;[dx, dy] = [Math.cos(angle) * speed, Math.sin(angle) * speed]
      }
      const move = moveAndSlide(engine, node, dx, dy)
      const { data } = engine.get(Transform)
      ;[x, y] = [data.x[node], data.y[node]]
      moved += Math.hypot(move.x, move.y)
      expect(Math.hypot(move.x, move.y)).toBeLessThan(Math.hypot(dx, dy) + 1)
      expect(depth()).toBeLessThan(0.3)
    }
    expect(moved).toBeGreaterThan(100)
  }
})

it('slides over many edges as over a single one', () => {
  for (const isRound of [true, false]) {
    const engine = new Engine().use(collisionPlugin())
    // The floor is one line, cut by grooves that are too narrow to fall in.
    const top = Array.from({ length: 40 }, (_, i) => [{ x: i * 20, y: 0 }, { x: i * 20 + 19.9, y: 0 }, { x: i * 20 + 19.95, y: 3 }]).flat()
    createNode(engine, [Transform(), Collider({ outline: [...top, { x: 800, y: 50 }, { x: 0, y: 50 }] })])
    const player = createNode(engine, [Transform({ x: 20, y: -8 }), isRound ? Collider({ radius: 8 }) : Collider({ width: 16, height: 16 })])
    for (let i = 0; i < 100; i++) {
      const move = moveAndSlide(engine, player, 7, 2)
      expect(move.x).toBeCloseTo(7, 1)
      expect([move.onFloor, move.onWall]).toEqual([true, false])
    }
  }
})

it('is a wall and a floor at once, and a contact of one node', () => {
  const engine = new Engine().use(collisionPlugin())
  const room = createNode(engine, [Transform(), Collider({ outline: L_SHAPE })])
  const box = createNode(engine, [Transform({ x: 30, y: -30 }), Collider({ width: 20, height: 20 })])
  const move = moveAndSlide(engine, box, -50, 50)
  expect([move.onFloor, move.onWall, move.onCeiling]).toEqual([true, true, false])
  const { x, y } = engine.get(Transform).data
  expect(x[box]).toBeCloseTo(9.95, 2)
  expect(y[box]).toBeCloseTo(-9.95, 2)
  const started: number[] = []
  engine.addSystem('fixed-step', () => forEachContactStarted(engine, box, room, (_, other) => started.push(other)), { after: 'collision' })
  for (let i = 0; i < 5; i++)
    engine.step(i * 1000 / 60)
  expect(started).toEqual([room])
  expect(engine.context.collision!.touching[0].others).toHaveLength(1)
  destroyNode(engine, room)
  engine.step(100)
  expect(isTouching(engine, box)).toBe(false)
})

it('is found by queries and rays, but not in its hole', () => {
  const engine = new Engine().use(collisionPlugin())
  const square = (half: number): Point[] => [{ x: -half, y: -half }, { x: half, y: -half }, { x: half, y: half }, { x: -half, y: half }]
  const ring = createNode(engine, [Transform({ x: 100, y: 100 }), Collider({ outline: [square(50), square(30)] })])
  expect(queryPoint(engine, 60, 100)).toEqual([ring])
  expect(queryPoint(engine, 100, 100)).toEqual([])
  expect(queryArea(engine, { x: 100, y: 100, radius: 29 })).toEqual([])
  expect(queryArea(engine, { x: 100, y: 100, radius: 31 })).toEqual([ring])
  expect(queryArea(engine, { x: 60, y: 60, radius: 2 })).toEqual([ring])
  expect(queryArea(engine, { x: 100, y: 100, width: 61, height: 5 })).toEqual([ring])
  expect(raycast(engine, 0, 100, 200, 100)).toMatchObject({ node: ring, x: 50, y: 100, normalX: -1, normalY: 0, distance: 50 })
  expect(raycast(engine, 100, 100, 200, 100)).toMatchObject({ node: ring, x: 130, normalX: -1 })
  // Through a corner, where two edges meet.
  expect(raycast(engine, 0, 0, 100, 100)?.x).toBeCloseTo(50, 3)
})

it('follows its node, a new array, and a mirror', () => {
  const engine = new Engine().use(collisionPlugin())
  const triangle = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 0, y: 40 }]
  const node = createNode(engine, [Transform(), Collider({ outline: triangle, width: 500 })])
  const { data } = engine.get(Transform)
  const step = (): void => engine.context.collision!.step()
  step()
  expect(queryPoint(engine, 5, 5)).toEqual([node])
  expect(queryPoint(engine, -5, 5)).toEqual([])
  data.scaleX[node] = -1
  step()
  expect(queryPoint(engine, 5, 5)).toEqual([])
  expect(queryPoint(engine, -5, 5)).toEqual([node])
  expect(raycast(engine, -100, 5, 100, 5)).toMatchObject({ x: -35 })
  engine.get(Collider).data.outline[node] = triangle.map(({ x, y }) => ({ x: x + 100, y }))
  step()
  expect(queryPoint(engine, -105, 5)).toEqual([node])
  engine.get(Collider).data.outline[node] = null
  step()
  expect(queryPoint(engine, 105, 0)).toEqual([])
})

it('is drawn where its node is', () => {
  const engine = new Engine().use(collisionPlugin())
  createNode(engine, [Transform({ x: 10, y: 0 }), Collider({ outline: L_SHAPE })])
  engine.context.collision!.step()
  engine.updateWorldTransforms()
  const draw = { engine, line: vi.fn(), rect: vi.fn(), circle: vi.fn(), text: vi.fn() }
  engine.debugLayers.get('Colliders')!(draw)
  expect(draw.line).toHaveBeenCalledTimes(L_SHAPE.length)
  expect(draw.line).toHaveBeenCalledWith(10, 0, 210, 0, expect.any(String))
})

it('says once for each array where its lines cross', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const engine = new Engine().use(collisionPlugin())
  const square = (x: number, y: number): Point[] => [{ x, y }, { x: x + 10, y }, { x: x + 10, y: y + 10 }, { x, y: y + 10 }]
  const outline = [square(0, 0), square(5, 4)]
  const nodes = [0, 50].map(x => createNode(engine, [Transform({ x }), Collider({ outline })]))
  createNode(engine, [Transform(), Collider({ outline: [square(0, 0), square(2, 20)] })])
  engine.step(0)
  engine.get(Transform).data.x[nodes[0]] = 5
  engine.step(100)
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn.mock.calls[0][0]).toMatch(/cross at \((10, 4|5, 10)\)/)
  warn.mockRestore()
})

it('says once that an outline has no area', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const engine = new Engine().use(collisionPlugin())
  const outline = [{ x: 0, y: 0 }, { x: 10, y: 0 }]
  const node = createNode(engine, [Transform(), Collider({ outline })])
  engine.step(0)
  engine.get(Transform).data.x[node] = 5
  engine.step(100)
  expect(queryPoint(engine, 5, 0)).toEqual([])
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn.mock.calls[0][0]).toContain('no area')
  warn.mockRestore()
})
