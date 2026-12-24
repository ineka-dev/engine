import type { NodeId } from '@ineka/engine'
import { addChild, createNode, defineTrait, destroyNode, Engine, NO_NODE, removeTrait, Transform } from '@ineka/engine'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Collider, collisionPlugin, forEachContact, forEachContactEnded, forEachContactStarted, isTouching, moveAndSlide } from '../src'

const Ball = defineTrait({}, { name: 'TestBall' })
const Brick = defineTrait({}, { name: 'TestBrick' })

let engine: Engine
let now: number

beforeEach(() => {
  engine = new Engine({ initialCapacity: 16 }).use(collisionPlugin())
  now = 0
  engine.step(now)
})

function step(): void {
  engine.step(now += 1000 / 60)
}

function box(x: number, y: number, options: Parameters<typeof Collider>[0] = {}, trait = Brick): NodeId {
  return createNode(engine, [Transform({ x, y }), Collider({ width: 10, height: 10, ...options }), trait()])
}

function place(node: NodeId, x: number, y = 0): void {
  const { data } = engine.get(Transform)
  data.x[node] = x
  data.y[node] = y
}

/** What was reported in the last step: `started`, `touching` and `ended`. */
function read(first = Ball, second = Brick): string {
  const seen: string[] = []
  forEachContactStarted(engine, first, second, (a, b) => seen.push(`+${a},${b}`))
  forEachContact(engine, first, second, (a, b) => seen.push(`=${a},${b}`))
  forEachContactEnded(engine, first, second, (a, b) => seen.push(`-${a},${b}`))
  return seen.join(' ')
}

describe('contacts', () => {
  it('start, go on and end', () => {
    const brick = box(0, 0)
    const ball = box(20, 0, {}, Ball)
    step()
    expect(read()).toBe('')
    place(ball, 8)
    step()
    expect(read()).toBe(`+${ball},${brick} =${ball},${brick}`)
    step()
    expect(read()).toBe(`=${ball},${brick}`)
    place(ball, 20)
    step()
    expect(read()).toBe(`-${ball},${brick}`)
    step()
    expect(read()).toBe('')
  })

  it('give a normal that moves the first node out, from both sides', () => {
    const brick = box(0, 0)
    const ball = box(0, -9, {}, Ball)
    step()
    const contacts: number[][] = []
    forEachContact(engine, Ball, Brick, (_, __, { normalX, normalY, depth, x, y }) => contacts.push([normalX, normalY, depth, x, y]))
    forEachContact(engine, brick, ball, (_, __, { normalX, normalY, depth, x, y }) => contacts.push([normalX, normalY, depth, x, y]))
    expect(contacts.flat().map(value => value + 0)).toEqual([0, -1, 1, 0, -4.5, 0, 1, 1, 0, -4.5])
  })

  it('come once per pair when both nodes have the trait', () => {
    box(0, 0)
    box(5, 0)
    box(5, 5)
    step()
    let count = 0
    forEachContact(engine, Brick, Brick, () => count++)
    expect(count).toBe(3)
  })

  it('can be read for one node', () => {
    const player = box(0, 0, {}, Ball)
    const other = box(5, 0)
    box(100, 0)
    step()
    const seen: number[][] = []
    forEachContact(engine, player, Collider, (a, b) => seen.push([a, b]))
    forEachContactStarted(engine, other, player, (a, b) => seen.push([a, b]))
    expect(seen).toEqual([[player, other], [other, player]])
    expect([isTouching(engine, player), isTouching(engine, player, Brick), isTouching(engine, player, Ball), isTouching(engine, Ball, other)]).toEqual([true, true, false, true])
  })

  it('skip nodes destroyed by the callback', () => {
    const ball = box(0, 0, { width: 100 }, Ball)
    const bricks = [box(-20, 0), box(0, 0), box(20, 0)]
    const other = box(0, 5, { width: 100 }, Ball)
    step()
    const seen: NodeId[] = []
    engine.addSystem('fixed-step', () => {
      forEachContact(engine, Ball, Brick, (_, brick) => {
        seen.push(brick)
        destroyNode(engine, brick)
      })
    })
    step()
    // Each brick touches both balls, but the second one comes too late.
    expect(seen.toSorted()).toEqual(bricks)
    expect(isTouching(engine, ball, Brick) || isTouching(engine, other, Brick)).toBe(false)
  })

  it('end once with NO_NODE when a node is destroyed, even if its ID is used again', () => {
    const ball = box(0, 0, {}, Ball)
    const brick = box(5, 0)
    step()
    destroyNode(engine, brick)
    expect(read()).toBe('')
    const reused = createNode(engine, [Transform()])
    expect(reused).toBe(brick)
    step()
    expect(read()).toBe(`-${ball},${NO_NODE}`)
    let count = 0
    forEachContactEnded(engine, ball, Brick, (_, other) => count += other === NO_NODE ? 1 : 100)
    forEachContactEnded(engine, reused, Collider, () => count += 100)
    expect(count).toBe(1)
    step()
    expect(read()).toBe('')
  })

  it('end with NO_NODE when a node is destroyed after it has moved away', () => {
    const ball = box(0, 0, {}, Ball)
    const brick = box(5, 0)
    step()
    place(brick, 50)
    step()
    destroyNode(engine, brick)
    expect(read()).toBe(`-${ball},${NO_NODE}`)
    destroyNode(engine, ball)
    expect(read()).toBe('')
  })

  it('end when a node loses its shape, and start again with it', () => {
    const ball = box(0, 0, {}, Ball)
    const brick = box(5, 0)
    step()
    removeTrait(engine, brick, Collider)
    step()
    expect(read()).toBe(`-${ball},${brick}`)
    engine.get(Collider).addNode(brick, { width: 10, height: 10 })
    step()
    expect(read()).toBe(`+${ball},${brick} =${ball},${brick}`)
  })

  it('replace each other when a node is destroyed and created at the same place', () => {
    const ball = box(0, 0, {}, Ball)
    const brick = box(5, 0)
    step()
    destroyNode(engine, brick)
    expect(box(5, 0)).toBe(brick)
    step()
    expect(read()).toBe(`+${ball},${brick} =${ball},${brick} -${ball},${NO_NODE}`)
  })

  it('are seen once by any fixed-step system', () => {
    const seen: string[] = []
    const listen = (name: string) => () => forEachContactStarted(engine, Ball, Brick, () => seen.push(name))
    engine.addSystem('fixed-step', listen('before'), { before: 'collision' })
    engine.addSystem('fixed-step', listen('after'), { after: 'collision' })
    box(0, 0, {}, Ball)
    box(5, 0)
    // Three fixed steps in one frame.
    engine.step(now += 50)
    step()
    expect(seen).toEqual(['after', 'before'])
  })

  it('stand still while the engine is paused', () => {
    const ball = box(0, 0, {}, Ball)
    const brick = box(5, 0)
    step()
    engine.pause()
    place(ball, 100)
    step()
    expect(isTouching(engine, ball, brick)).toBe(true)
    engine.resume()
    step()
    expect(isTouching(engine, ball, brick)).toBe(false)
  })
})

describe('a Collider', () => {
  it('follows position, rotation and scale through its parents', () => {
    const parent = createNode(engine, [Transform({ x: 100, y: 0, rotation: Math.PI / 2, scaleX: 2, scaleY: 2 })])
    // At (100, 40) in the world, 40 px high and 4 px wide.
    const child = createNode(engine, [Transform({ x: 20 }), Collider({ width: 20, height: 2 })])
    addChild(engine, parent, child)
    const probe = box(100, 63, {}, Ball)
    step()
    expect(isTouching(engine, probe, child)).toBe(true)
    place(probe, 109, 40)
    step()
    expect(isTouching(engine, probe, child)).toBe(false)
    engine.get(Transform).data.x[parent] = 110
    step()
    expect(isTouching(engine, probe, child)).toBe(true)
  })

  it('is a real rotated box, not the upright box around it', () => {
    const diamond = createNode(engine, [Transform({ rotation: Math.PI / 4 }), Collider({ width: 20, height: 20 })])
    const probe = box(13, 13, { width: 4, height: 4 })
    step()
    expect(isTouching(engine, probe, diamond)).toBe(false)
    place(probe, 8, 8)
    step()
    expect(isTouching(engine, probe, diamond)).toBe(true)
  })

  it('can be a circle, with an offset that turns with the node', () => {
    const wheel = createNode(engine, [Transform({ rotation: Math.PI }), Collider({ radius: 10, offsetX: 20 })])
    const probe = box(-20, 14)
    step()
    expect(isTouching(engine, probe, wheel)).toBe(true)
    // Outside of the circle, but inside of the square around it.
    place(probe, -7.5, 12.5)
    step()
    expect(isTouching(engine, probe, wheel)).toBe(false)
  })

  it('touches only what both masks accept, and follows their changes', () => {
    const [one, two] = [1 << 1, 1 << 31]
    const a = box(0, 0, { layer: one, mask: ~one })
    const b = box(5, 0, { layer: one, mask: ~one })
    const c = box(0, 5, { layer: two })
    step()
    expect([isTouching(engine, a, b), isTouching(engine, a, c), isTouching(engine, b, c)]).toEqual([false, true, true])
    engine.get(Collider).data.mask[c] = one >> 1
    step()
    expect(isTouching(engine, a, c)).toBe(false)
  })

  it('says when it is a sensor, and never touches its own children', () => {
    const player = box(0, 0)
    const hitbox = box(0, 0, { isSensor: true })
    addChild(engine, player, hitbox)
    const other = box(5, 0)
    step()
    expect(isTouching(engine, player, hitbox)).toBe(false)
    const sensors: boolean[] = []
    forEachContact(engine, other, player, (_, __, contact) => sensors.push(contact.isSensor))
    forEachContact(engine, other, hitbox, (_, __, contact) => sensors.push(contact.isSensor))
    expect(sensors).toEqual([false, true])
  })

  it('without a size touches nothing, and tiles side by side do not touch', () => {
    const empty = createNode(engine, [Transform(), Collider()])
    const tile = box(0, 0)
    box(10, 0)
    step()
    expect([isTouching(engine, empty), isTouching(engine, tile)]).toEqual([false, false])
  })
})

describe('the plugin', () => {
  it('follows a graph that grows', () => {
    const first = box(0, 0, {}, Ball)
    for (let i = 0; i < 100; i++)
      box(100 + i * 20, 0)
    const last = box(5, 0)
    step()
    expect(isTouching(engine, first, last)).toBe(true)
    for (let i = 0; i < 300; i++)
      box(100 + i * 20, 100)
    place(last, 300, 100)
    step()
    expect(isTouching(engine, first, last)).toBe(false)
    expect(isTouching(engine, last)).toBe(true)
  })

  it('stops a character close to the wall in a game in meters', () => {
    engine = new Engine().use(collisionPlugin({ unitsPerMeter: 1 }))
    createNode(engine, [Transform({ x: 6 }), Collider({ width: 2, height: 10 })])
    const player = createNode(engine, [Transform(), Collider({ radius: 0.6 })])
    engine.step(now = 0)
    for (let i = 0; i < 60; i++) {
      expect(moveAndSlide(engine, player, 0.1, 0.01).onWall).toBe(i >= 44)
      step()
    }
    expect(Math.abs(engine.get(Transform).data.x[player] - 4.4)).toBeLessThan(0.001)
    expect(engine.get(Transform).data.y[player]).toBeCloseTo(0.6, 3)
    expect(isTouching(engine, player)).toBe(true)
  })

  it('refuses a unit that makes no sense', () => {
    for (const unitsPerMeter of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() => new Engine().use(collisionPlugin({ unitsPerMeter }))).toThrow('unitsPerMeter')
  })

  it('leaves nothing behind, and can be installed again', () => {
    const a = box(0, 0)
    const b = box(5, 0)
    step()
    engine.uninstall('collision')
    expect([engine.context.collision, engine.debugLayers.size, engine.systems.map(system => system.name)]).toEqual([undefined, 0, ['transform']])
    expect(() => isTouching(engine, a, b)).toThrow('collisionPlugin')
    destroyNode(engine, a)
    const c = box(5, 5)
    engine.use(collisionPlugin())
    step()
    expect(isTouching(engine, b, c)).toBe(true)
    expect(() => engine.destroy()).not.toThrow()
    expect(engine.context.collision).toBeUndefined()
  })

  it('draws its shapes', () => {
    createNode(engine, [Transform(), Collider({ radius: 5 })])
    box(50, 0)
    step()
    const draw = { engine, line: vi.fn(), rect: vi.fn(), circle: vi.fn(), text: vi.fn() }
    engine.debugLayers.get('Colliders')!(draw)
    expect(draw.circle).toHaveBeenCalledWith(0, 0, 5, expect.any(String))
    expect(draw.line).toHaveBeenCalledTimes(4)
    expect(draw.line).toHaveBeenCalledWith(45, -5, 55, -5, expect.any(String))
  })
})
