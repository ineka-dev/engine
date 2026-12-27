import { Engine } from '@ineka/engine'
import { expect, it } from 'vitest'
import { Grid } from '../src/Grid'
import { createManifold } from '../src/manifold'
import { collide, sweep } from '../src/narrow'
import { Shapes } from '../src/Shapes'

/** The same numbers at each run. */
function createRandom(seed: number): (min: number, max: number) => number {
  let state = seed
  return (min, max) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return min + state / 2 ** 32 * (max - min)
  }
}

function setRandom(shapes: Shapes, index: number, random: (min: number, max: number) => number, spread: number): void {
  const isCircle = random(0, 1) < 0.4
  const rotation = random(0, 1) < 0.3 ? 0 : random(-4, 4)
  shapes.set(index, random(-spread, spread), random(-spread, spread), random(2, 30), random(2, 30), isCircle ? random(2, 20) : 0, rotation)
}

it('gives a normal and a depth that separate any two shapes', () => {
  const shapes = new Shapes(new Engine())
  const random = createRandom(1)
  const manifold = createManifold()
  let count = 0
  for (let i = 0; i < 20000; i++) {
    setRandom(shapes, 0, random, 40)
    setRandom(shapes, 1, random, 40)
    if (!collide(shapes, 0, 1, manifold))
      continue
    count++
    const { normalX, normalY, depth } = manifold
    expect(Math.hypot(normalX, normalY)).toBeCloseTo(1, 9)
    // A little less is still touching, unless only a corner is left. All of it is not.
    if (depth > 1) {
      shapes.x[0] += normalX * (depth - 0.5)
      shapes.y[0] += normalY * (depth - 0.5)
      expect(collide(shapes, 0, 1, manifold)).toBe(true)
      shapes.x[0] += normalX * 0.5
      shapes.y[0] += normalY * 0.5
    }
    else {
      shapes.x[0] += normalX * depth
      shapes.y[0] += normalY * depth
    }
    expect(collide(shapes, 0, 1, manifold)).toBe(false)
  }
  expect(count).toBeGreaterThan(5000)
})

it('sees the same contact from both sides', () => {
  const shapes = new Shapes(new Engine())
  const random = createRandom(2)
  const [one, two] = [createManifold(), createManifold()]
  for (let i = 0; i < 5000; i++) {
    setRandom(shapes, 0, random, 40)
    setRandom(shapes, 1, random, 40)
    const isTouching = collide(shapes, 0, 1, one)
    expect(collide(shapes, 1, 0, two)).toBe(isTouching)
    if (isTouching)
      expect(Math.abs(one.depth - two.depth)).toBeLessThan(Math.max(1, one.depth) * 0.1)
  }
})

it('sweeps like many small moves', () => {
  const shapes = new Shapes(new Engine())
  const { hit: hitDepth } = shapes.depths
  const random = createRandom(3)
  const manifold = createManifold()
  const hit = { time: 0, normalX: 0, normalY: 0 }
  const STEPS = 400
  let hits = 0
  for (let i = 0; i < 4000; i++) {
    setRandom(shapes, 0, random, 100)
    setRandom(shapes, 1, random, 30)
    const [x, y, dx, dy] = [shapes.x[0], shapes.y[0], random(-200, 200), random(-200, 200)]
    if (collide(shapes, 0, 1, manifold))
      continue
    const isHit = sweep(shapes, 0, dx, dy, 1, hitDepth, hit)
    let first = -1
    let deepest = 0
    for (let step = 1; step <= STEPS; step++) {
      shapes.x[0] = x + dx * step / STEPS
      shapes.y[0] = y + dy * step / STEPS
      if (!collide(shapes, 0, 1, manifold))
        continue
      deepest = Math.max(deepest, manifold.depth)
      if (first < 0 && manifold.depth > hitDepth)
        first = step / STEPS
    }
    if (isHit) {
      hits++
      if (first >= 0)
        expect(Math.abs(first - hit.time)).toBeLessThan(0.03)
      expect(Math.hypot(hit.normalX, hit.normalY)).toBeCloseTo(1, 6)
      expect(hit.normalX * dx + hit.normalY * dy).toBeLessThanOrEqual(1e-6)
    }
    else {
      // Only a graze can be missed.
      expect(deepest).toBeLessThan(hitDepth + 0.05)
    }
  }
  expect(hits).toBeGreaterThan(400)
})

it('finds every shape near a line, whatever their sizes', () => {
  const engine = new Engine({ initialCapacity: 600 })
  const shapes = new Shapes(engine)
  const grid = new Grid(shapes)
  const random = createRandom(4)
  for (let id = 0; id < 600; id++) {
    const size = 2 ** random(0, 11)
    shapes.set(id, random(-3000, 3000), random(-3000, 3000), size, random(1, size), 0, random(-3, 3))
    grid.update(id)
  }
  // Moved and removed ones too.
  for (let id = 0; id < 600; id += 3) {
    shapes.x[id] += random(-500, 500)
    grid.update(id)
  }
  for (let id = 0; id < 600; id += 7)
    grid.remove(id)

  for (let i = 0; i < 600; i++) {
    const [x, y] = [random(-3500, 3500), random(-3500, 3500)]
    const isLine = i % 2 === 0
    const [dx, dy] = isLine ? [random(-4000, 4000), random(-4000, 4000)] : [0, 0]
    shapes.set(shapes.scratch, x, y, random(0, 40), random(0, 40), 0, 0)
    grid.search(x, y, x + dx, y + dy, shapes.halfWidth[600], shapes.halfHeight[600])
    expect(new Set(grid.found).size).toBe(grid.found.length)
    const hit = { time: 0, normalX: 0, normalY: 0 }
    const manifold = createManifold()
    for (let id = 0; id < 600; id++) {
      if (id % 7 !== 0 && (collide(shapes, 600, id, manifold) || sweep(shapes, 600, dx, dy, id, 0, hit)))
        expect(grid.found).toContain(id)
    }
  }
})

it('leaves out what is far from a diagonal line, whatever the size of the graph', () => {
  for (const initialCapacity of [100, 5000]) {
    const engine = new Engine({ initialCapacity })
    const shapes = new Shapes(engine)
    const grid = new Grid(shapes)
    for (let id = 0; id < 100; id++) {
      shapes.set(id, id % 10 * 100, Math.floor(id / 10) * 100, 10, 10, 0, 0)
      grid.update(id)
    }
    grid.search(0, 0, 900, 900, 5, 5)
    expect([...grid.found].sort((a, b) => a - b)).toEqual([0, 11, 22, 33, 44, 55, 66, 77, 88, 99])
  }
})

it('survives places that are not numbers', () => {
  const engine = new Engine({ initialCapacity: 10 })
  const shapes = new Shapes(engine)
  const grid = new Grid(shapes)
  for (const [id, x] of [Number.NaN, Number.POSITIVE_INFINITY, 1e300].entries()) {
    shapes.set(id, x, 0, 5, 5, 0, 0)
    grid.update(id)
    grid.search(x, 0, 0, x, 5, 5)
    expect(grid.found).toEqual([])
  }
})
