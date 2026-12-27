import type { NodeId, TraitInitializer } from '@ineka/engine'
import { Collider, collisionPlugin, forEachContactStarted, isTouching, moveAndSlide } from '@ineka/collision'
import { addChild, createNode, defineTrait, destroyNode, Engine, removeTrait, Transform } from '@ineka/engine'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyForce, applyImpulse, Body, physicsPlugin, Velocity } from '../src'

const Ball = defineTrait({}, { name: 'PhysicsTestBall' })
const Brick = defineTrait({}, { name: 'PhysicsTestBrick' })

let engine: Engine
let now: number

function start(gravity?: number): void {
  engine = new Engine({ initialCapacity: 64 }).use(collisionPlugin()).use(physicsPlugin({ gravity }))
  now = 0
  engine.step(now)
}

function run(seconds: number, afterStep?: () => void): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.step(now += 1000 / 60)
    afterStep?.()
  }
}

function create(x: number, y: number, ...traits: TraitInitializer[]): NodeId {
  return createNode(engine, [Transform({ x, y }), ...traits])
}

function wall(x: number, y: number, width: number, height: number, ...traits: TraitInitializer[]): NodeId {
  return create(x, y, Collider({ width, height }), ...traits)
}

const at = (node: NodeId) => ({ x: engine.get(Transform).data.x[node], y: engine.get(Transform).data.y[node], rotation: engine.get(Transform).data.rotation[node] })
const speedOf = (node: NodeId) => ({ x: engine.get(Velocity).data.x[node], y: engine.get(Velocity).data.y[node], angular: engine.get(Velocity).data.angular[node] })

beforeEach(() => start())

describe('velocity', () => {
  it('moves and turns a node, without gravity and through walls', () => {
    wall(50, 0, 10, 100)
    const node = create(0, 0, Velocity({ x: 100, y: 10, angular: 1 }), Collider({ radius: 5 }))
    run(1)
    expect(at(node).x).toBeCloseTo(100, 2)
    expect(at(node).y).toBeCloseTo(10, 2)
    expect(at(node).rotation).toBeCloseTo(1, 3)
  })

  it('is in world space, whatever the parent does', () => {
    const parent = create(100, 0)
    Object.assign(engine.get(Transform).data.rotation, { [parent]: Math.PI / 2 })
    engine.get(Transform).data.scaleX[parent] = 2
    const child = create(0, 0, Velocity({ x: 60 }))
    addChild(engine, parent, child)
    run(1)
    expect(engine.get(Transform).data.worldX[child]).toBeCloseTo(160, 2)
    expect(engine.get(Transform).data.worldY[child]).toBeCloseTo(0, 2)
    // It is carried by a parent that moves.
    engine.get(Velocity).addNode(parent, { x: 0, y: 30 })
    run(1)
    expect(engine.get(Transform).data.worldX[child]).toBeCloseTo(220, 1)
    expect(engine.get(Transform).data.worldY[child]).toBeCloseTo(30, 1)
  })

  it('stops with the pause', () => {
    const node = create(0, 0, Velocity({ x: 60 }))
    engine.pause()
    run(1)
    expect(at(node).x).toBe(0)
    engine.resume()
    run(1)
    expect(at(node).x).toBeCloseTo(60, 2)
  })
})

describe('a ball that keeps its speed', () => {
  it('bounces for 60 seconds between walls and bricks, and never goes through', () => {
    for (let i = 0; i < 6; i++) {
      start(0)
      wall(400, -50, 1000, 100)
      wall(400, 650, 1000, 100)
      wall(-50, 300, 100, 800)
      wall(850, 300, 100, 800)
      for (let brick = 0; brick < 50; brick++)
        wall(80 + brick % 10 * 70, 50 + Math.floor(brick / 10) * 30, 60, 20)
      const angle = 0.3 + i
      const ball = create(400, 500, Collider({ radius: 8 }), Velocity({ x: 500 * Math.cos(angle), y: 500 * Math.sin(angle) }), Body({ bounce: 1, friction: 0 }))
      let hits = 0
      engine.addSystem('fixed-step', () => forEachContactStarted(engine, ball, Collider, () => hits++))
      run(60, () => {
        const { x, y } = at(ball)
        expect(Math.min(x - 8, 792 - x, y - 8, 592 - y)).toBeGreaterThan(-0.2)
      })
      expect(Math.hypot(speedOf(ball).x, speedOf(ball).y)).toBeCloseTo(500, 2)
      expect(hits).toBeGreaterThan(50)
    }
  }, 30000)

  it('breaks bricks from a system that runs after physics, and still bounces', () => {
    start(0)
    wall(100, 0, 60, 20, Brick())
    const ball = create(100, 100, Collider({ radius: 8 }), Velocity({ y: -500 }), Body({ bounce: 1, friction: 0 }), Ball())
    engine.addSystem('fixed-step', () => {
      forEachContactStarted(engine, Ball, Brick, (_, brick) => destroyNode(engine, brick))
    }, { name: 'break', after: 'physics' })
    run(0.5)
    expect(engine.get(Brick).activeNodeCount).toBe(0)
    expect(speedOf(ball).y).toBe(500)
  })

  it('keeps its angle on a row of tiles without gaps', () => {
    start(0)
    for (let i = 0; i < 60; i++) {
      wall(i * 16, 0, 16, 16)
      wall(i * 16, 300, 16, 16)
    }
    wall(-58, 150, 100, 400)
    wall(1002, 150, 100, 400)
    const ball = create(200, 150, Collider({ radius: 8 }), Velocity({ x: 300, y: 400 }), Body({ bounce: 1, friction: 0 }))
    run(60, () => expect(Math.abs(speedOf(ball).x)).toBeCloseTo(300, 3))
  })

  it('comes back to the same height with gravity', () => {
    wall(0, 500, 1000, 100)
    const ball = create(0, 0, Collider({ radius: 10 }), Body({ bounce: 1 }))
    run(30)
    let highest = 1000
    run(10, () => highest = Math.min(highest, at(ball).y))
    expect(Math.abs(highest)).toBeLessThan(2)
  })

  it('leaves a paddle moved by hand', () => {
    start(0)
    const paddle = wall(0, 100, 100, 20)
    const ball = create(0, 0, Collider({ radius: 8 }), Velocity({ y: 300 }), Body({ bounce: 1, friction: 0 }))
    engine.addSystem('fixed-step', () => engine.get(Transform).data.x[paddle] += 1, { before: 'collision' })
    run(0.5)
    expect(speedOf(ball)).toMatchObject({ x: 0, y: -300 })
  })
})

describe('fast nodes', () => {
  it.each([500, 5000, 500000])('do not go through a 1 px wall at %i px/s', (speed) => {
    for (let i = 0; i < 40; i++) {
      start(0)
      wall(300, 0, 1, 1e6)
      const angle = (i / 40 - 0.5) * 1.5
      const shape = i % 2 ? Collider({ radius: 4 }) : Collider({ width: 8, height: 8 })
      const node = createNode(engine, [Transform({ x: i, rotation: i }), shape, Velocity({ x: speed * Math.cos(angle), y: speed * Math.sin(angle) }), Body({ bounce: 1, friction: 0 })])
      run(speed === 500 ? 2 : 0.5)
      expect(at(node).x).toBeLessThan(300)
    }
  })

  it('do not pass each other', () => {
    for (let i = 0; i < 50; i++) {
      start(0)
      const a = create(-300 - i, 0, Collider({ radius: 8 }), Velocity({ x: 1000 + i * 100 }), Body({ bounce: 1 }))
      const b = create(300, 0, Collider({ radius: 8 }), Velocity({ x: -1000 - i * 70 }), Body({ bounce: 1 }))
      run(1)
      expect(at(a).x).toBeLessThan(at(b).x)
      expect(speedOf(a).x).toBeCloseTo(-1000 - i * 70, 1)
    }
  })
})

describe('at rest', () => {
  it('a stack of ten boxes stands still', () => {
    wall(0, 500, 1000, 100)
    const boxes = Array.from({ length: 10 }, (_, i) => create(i % 2 * 2, 430 - i * 42, Collider({ width: 40, height: 40 }), Body()))
    run(20)
    const before = boxes.map(at)
    run(20)
    boxes.forEach((box, i) => {
      expect(Math.hypot(at(box).x - before[i].x, at(box).y - before[i].y)).toBeLessThan(0.01)
      expect(Math.abs(at(box).y - (430 - i * 40))).toBeLessThan(2)
      expect(Math.abs(at(box).rotation)).toBeLessThan(0.01)
    })
  })

  it('a box holds on a gentle slope, and slides on a steep one', () => {
    const distances = [0.35, 0.45].map((angle) => {
      start()
      createNode(engine, [Transform({ rotation: angle }), Collider({ width: 2000, height: 20 })])
      const box = createNode(engine, [Transform({ x: 25 * Math.sin(angle), y: -25 * Math.cos(angle), rotation: angle }), Collider({ width: 30, height: 30 }), Body({ friction: 0.4 })])
      run(1)
      const from = at(box)
      run(2)
      return Math.hypot(at(box).x - from.x, at(box).y - from.y)
    })
    expect(distances[0]).toBeLessThan(0.01)
    // From 1 to 3 seconds, at g * (sin - friction * cos).
    expect(Math.abs(distances[1] / (1000 * (Math.sin(0.45) - 0.4 * Math.cos(0.45)) * 4) - 1)).toBeLessThan(0.01)
  })

  it('a box slides on tiles without catching on their sides', () => {
    for (let i = 0; i < 80; i++)
      wall(i * 16, 100, 16, 16)
    const box = create(100, 82, Collider({ width: 20, height: 20 }), Velocity({ x: 50 }), Body({ friction: 0 }))
    run(10)
    expect(speedOf(box).x).toBeCloseTo(50, 3)
    expect(isTouching(engine, box)).toBe(true)
  })
})

describe('a body', () => {
  it('shares its speed by mass, and turns when it is hit on a side', () => {
    start(0)
    const heavy = create(0, 0, Collider({ radius: 10 }), Velocity({ x: 100 }), Body({ mass: 3 }))
    const light = create(100, 0, Collider({ radius: 10 }), Body({ mass: 1 }))
    run(2)
    expect(speedOf(heavy).x).toBeCloseTo(75, 1)
    expect(speedOf(light).x).toBeCloseTo(75, 1)

    const box = create(0, 500, Collider({ width: 40, height: 40 }), Body())
    const locked = create(0, 600, Collider({ width: 40, height: 40 }), Body({ lockRotation: true }))
    for (const y of [485, 585])
      create(-100, y, Collider({ radius: 5 }), Velocity({ x: 300 }), Body())
    run(1)
    expect(speedOf(box).angular).toBeGreaterThan(0.5)
    expect(speedOf(locked).angular).toBe(0)
    expect(at(locked).rotation).toBe(0)
  })

  it('rides on a kinematic lift, which nothing stops', () => {
    const lift = wall(0, 100, 200, 20, Velocity({ x: 40, y: -30 }), Body({ type: 'kinematic' }))
    const box = create(0, 80, Collider({ width: 20, height: 20 }), Body())
    run(2)
    expect(at(lift).y).toBeCloseTo(40, 2)
    expect(at(box).y).toBeCloseTo(20, 0)
    expect(speedOf(box).x).toBeCloseTo(40, 1)
    expect(isTouching(engine, box, lift)).toBe(true)
  })

  it('does not move when it is static, and falls as asked otherwise', () => {
    const fixed = wall(0, 0, 10, 10, Velocity({ x: 50 }), Body({ type: 'static' }))
    const floating = create(100, 0, Body({ gravityScale: 0 }))
    const slowed = create(200, 0, Body({ damping: 2 }))
    const falling = create(300, 0, Body())
    run(3)
    expect(at(fixed)).toEqual({ x: 0, y: 0, rotation: 0 })
    expect(at(floating).y).toBe(0)
    expect(speedOf(slowed).y).toBeCloseTo(500, -1)
    expect(at(falling).y).toBeCloseTo(4500, 0)
  })

  it('uses the Velocity given after it, and gets one otherwise', () => {
    expect(speedOf(create(0, 0, Body(), Velocity({ x: 5 }))).x).toBe(5)
    expect(speedOf(create(0, 0, Body())).x).toBe(0)
  })

  it('turns around the center of its shape', () => {
    start(0)
    const box = create(0, 0, Collider({ width: 10, height: 10, offsetX: 20 }), Velocity({ angular: Math.PI }), Body())
    run(1)
    expect(at(box).x).toBeCloseTo(40, 1)
    expect(at(box).y).toBeCloseTo(0, 1)
  })

  it('goes through sensors, and gets out of a wall without a jump', () => {
    start(0)
    create(50, 0, Collider({ width: 10, height: 100, isSensor: true }))
    const ball = create(0, 0, Collider({ radius: 5 }), Velocity({ x: 100 }), Body())
    run(1)
    expect(at(ball).x).toBeCloseTo(100, 1)

    wall(500, 0, 100, 100)
    const stuck = create(460, 0, Collider({ radius: 10 }), Body())
    run(3)
    expect(at(stuck).x).toBeCloseTo(440, 0)
    expect(Math.abs(speedOf(stuck).x)).toBeLessThan(1)
  })
})

describe('forces', () => {
  it('change the speed by mass, and turn what is pushed away from its center', () => {
    start(0)
    const node = create(0, 0, Collider({ width: 10, height: 10 }), Body({ mass: 2 }))
    run(0.1)
    applyImpulse(engine, node, 100, 0)
    expect(speedOf(node)).toEqual({ x: 50, y: 0, angular: 0 })
    applyImpulse(engine, node, 0, 100, at(node).x + 5)
    expect(speedOf(node).angular).toBeGreaterThan(0)
    applyImpulse(engine, wall(100, 100, 5, 5), 100, 0)
  })

  it('push for as long as they are applied', () => {
    start(0)
    const node = create(0, 0, Body({ mass: 2 }))
    engine.addSystem('fixed-step', () => applyForce(engine, node, 200, 0), { before: 'physics' })
    run(1)
    expect(speedOf(node).x).toBeCloseTo(100, 2)
  })
})

describe('the plugin', () => {
  it('needs collisions, and runs after them', () => {
    expect(() => new Engine().use(physicsPlugin())).toThrow('collision')
    expect(engine.systems.map(system => system.name)).toEqual(['collision', 'physics', 'transform'])
  })

  it('gives the same game whatever the unit is', () => {
    // A power of two changes no digit, so every value has to be the same.
    const play = (size: number): number[] => {
      engine = new Engine({ initialCapacity: 64 }).use(collisionPlugin({ unitsPerMeter: 100 * size })).use(physicsPlugin())
      engine.step(now = 0)
      const shape = (x: number, y: number, width: number, height: number, rotation = 0): TraitInitializer[] =>
        [Transform({ x: x * size, y: y * size, rotation }), Collider({ width: width * size, height: height * size })]
      const ball = (x: number, y: number, radius: number): TraitInitializer[] =>
        [Transform({ x: x * size, y: y * size }), Collider({ radius: radius * size })]

      for (let i = 0; i < 40; i++)
        createNode(engine, shape(i * 16, 400, 16, 16))
      createNode(engine, shape(0, 300, 20, 400))
      createNode(engine, shape(640, 300, 20, 400))
      createNode(engine, shape(450, 330, 200, 10, 0.4))
      const rock = [[-90, 60], [-70, -10], [-30, 25], [0, -30], [40, 20], [90, 60]].map(([px, py]) => ({ x: px * size, y: py * size }))
      createNode(engine, [Transform({ x: 200 * size, y: 340 * size }), Collider({ outline: rock })])
      for (let i = 0; i < 30; i++) {
        const [x, y] = [60 + i * 97 % 520, 300 - i * 25]
        createNode(engine, [...(i % 3 ? shape(x, y, 12 + i, 20, i % 2) : ball(x, y, 4 + i / 3)), Velocity({ x: (i * 53 % 200 - 100) * size }), Body({ bounce: i % 4 / 5 })])
      }
      // Two that are in each other: they are pushed apart at the highest speed.
      createNode(engine, [...ball(300, -600, 40), Body()])
      createNode(engine, [...ball(302, -600, 40), Body()])
      const player = createNode(engine, shape(200, 300, 14, 24))
      const corner = createNode(engine, ball(100, 380, 9))
      engine.addSystem('fixed-step', (_, delta) => {
        moveAndSlide(engine, player, 90 * size * delta, 300 * size * delta)
        moveAndSlide(engine, corner, -120 * size * delta, 40 * size * delta)
      }, { before: 'collision' })
      run(6)
      const { x, y, rotation } = engine.get(Transform).data
      return [...x.map(value => value / size), ...y.map(value => value / size), ...rotation]
    }

    const inPixels = play(1)
    expect(play(1 / 64)).toEqual(inPixels)
    expect(play(4)).toEqual(inPixels)
  })

  it('can change gravity while the game runs', () => {
    const node = create(0, 0, Body())
    Object.assign(engine.context.physics!.gravity, { x: 100, y: 0 })
    run(1)
    expect(speedOf(node)).toMatchObject({ y: 0 })
    expect(speedOf(node).x).toBeCloseTo(100, 2)
  })

  it('survives nodes that come and go at any time, while the graph grows', () => {
    wall(0, 300, 2000, 100)
    let count = 0
    const drop = (): NodeId => create(count++ * 37 % 400 - 200, -50, count % 2 ? Collider({ radius: 8 }) : Collider({ width: 14, height: 14 }), Body({ bounce: 0.5 }), Ball())
    engine.addSystem('fixed-step', () => {
      forEachContactStarted(engine, Ball, Ball, (first, second) => {
        destroyNode(engine, count % 3 ? first : second)
        drop()
      })
      drop()
    }, { name: 'between', after: 'collision', before: 'physics' })
    engine.addSystem('fixed-step', () => {
      const balls = engine.query(Ball)
      if (balls.activeNodeCount > 150)
        destroyNode(engine, balls.activeNodes[count % balls.activeNodeCount])
      if (count % 5 === 0)
        removeTrait(engine, balls.activeNodes[0], Collider)
      if (count % 7 === 0)
        removeTrait(engine, balls.activeNodes[1], Velocity)
    }, { name: 'after', after: 'physics' })
    const onError = vi.fn()
    engine.on('error', onError)
    run(10, () => {
      const { activeNodes, activeNodeCount } = engine.get(Ball)
      for (let i = 0; i < activeNodeCount; i++)
        expect(Number.isFinite(at(activeNodes[i]).x + at(activeNodes[i]).y)).toBe(true)
    })
    expect(onError).not.toHaveBeenCalled()
    expect(engine.graph.maxNodes).toBeGreaterThan(64)
  })

  it('leaves nothing behind, and can be installed again', () => {
    const node = create(0, 0, Body())
    expect(() => engine.uninstall('collision')).toThrow('physics')
    engine.uninstall('physics')
    expect([engine.context.physics, [...engine.debugLayers.keys()], engine.systems.map(system => system.name)]).toEqual([undefined, ['Colliders'], ['collision', 'transform']])
    run(1)
    expect(at(node).y).toBe(0)
    engine.use(physicsPlugin())
    run(1)
    expect(at(node).y).toBeGreaterThan(400)
    engine.destroy()
    expect(engine.context.physics).toBeUndefined()
  })

  it('draws where nodes go', () => {
    start(0)
    create(0, 0, Velocity({ x: 100 }))
    create(0, 50, Velocity())
    const line = vi.fn()
    engine.debugLayers.get('Velocities')!({ engine, line, rect: vi.fn(), circle: vi.fn(), text: vi.fn() })
    run(0.02)
    engine.debugLayers.get('Velocities')!({ engine, line, rect: vi.fn(), circle: vi.fn(), text: vi.fn() })
    expect(line).toHaveBeenCalledTimes(2)
    const [x1, y1, x2, y2] = line.mock.calls[1]
    expect([x2 - x1, y2 - y1]).toEqual([25, 0])
  })
})

describe('an outline', () => {
  const room = [{ x: 0, y: 0 }, { x: 0, y: 300 }, { x: 400, y: 300 }, { x: 400, y: 0 }, { x: 420, y: 0 }, { x: 420, y: 320 }, { x: -20, y: 320 }, { x: -20, y: 0 }]
  const outline = (points: { x: number, y: number }[], ...traits: TraitInitializer[]): NodeId => create(0, 0, Collider({ outline: points }), ...traits)

  it('holds a stack in its corner, against its wall', () => {
    outline(room)
    const boxes = Array.from({ length: 5 }, (_, i) => create(20, 280 - i * 40, Collider({ width: 40, height: 40 }), Body()))
    engine.addSystem('fixed-step', () => boxes.forEach(box => applyForce(engine, box, -300, 0)), { before: 'physics' })
    run(3)
    const before = boxes.map(at)
    run(5)
    boxes.forEach((box, i) => {
      expect(Math.hypot(at(box).x - before[i].x, at(box).y - before[i].y)).toBeLessThan(0.02)
      expect(at(box).x).toBeCloseTo(20, 0)
      expect(Math.abs(at(box).y - (280 - i * 40))).toBeLessThan(2)
      expect(Math.abs(at(box).rotation)).toBeLessThan(0.01)
    })
  })

  it('stops balls at any speed, also those that roll in it', () => {
    outline(room)
    for (const speed of [300, 3000, 30000]) {
      const ball = create(100, 290, Collider({ radius: 10 }), Velocity({ x: speed }), Body({ bounce: 0.5, friction: 0 }))
      run(2, () => expect(at(ball).x).toBeLessThan(391))
      expect(at(ball).x).toBeGreaterThan(9)
      expect(at(ball).y).toBeCloseTo(290, 0)
      destroyNode(engine, ball)
    }
  })

  it('stops a ball between two walls that are close', () => {
    start(0)
    outline([{ x: -30, y: -50 }, { x: 60, y: -50 }, { x: 60, y: 50 }, { x: 22, y: 50 }, { x: 22, y: -30 }, { x: 0, y: -30 }, { x: 0, y: 50 }, { x: -30, y: 50 }])
    const ball = create(10, 20, Collider({ radius: 10 }), Velocity({ x: 200 }), Body({ bounce: 1, friction: 0 }))
    run(5, () => {
      expect(at(ball).x).toBeGreaterThan(9.8)
      expect(at(ball).x).toBeLessThan(12.2)
    })
  })

  it('lets a ball roll down a curve of many edges and up again', () => {
    const half = Array.from({ length: 65 }, (_, i) => ({ x: Math.cos(i / 64 * Math.PI) * 200, y: Math.sin(i / 64 * Math.PI) * 200 }))
    outline([...half, { x: -230, y: 0 }, { x: -230, y: 230 }, { x: 230, y: 230 }, { x: 230, y: 0 }])
    const ball = create(-189, 0, Collider({ radius: 10 }), Body({ friction: 0, bounce: 0 }))
    let [right, highest] = [-200, 200]
    run(3, () => {
      const { x, y } = at(ball)
      expect(Math.hypot(x, y)).toBeLessThan(192)
      right = Math.max(right, x)
      if (x > 100)
        highest = Math.min(highest, y)
    })
    // It loses a bit of speed at each corner.
    expect(right).toBeGreaterThan(170)
    expect(highest).toBeLessThan(80)
  })

  it('can move by itself, and does not fall', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const lift = outline([{ x: -100, y: 0 }, { x: 0, y: 10 }, { x: 100, y: 0 }, { x: 100, y: 30 }, { x: -100, y: 30 }], Velocity({ y: -30 }), Body({ type: 'kinematic' }))
    const box = create(0, -10, Collider({ width: 20, height: 20 }), Body())
    run(2)
    expect(at(lift).y).toBeCloseTo(-60, 2)
    expect(at(box).y).toBeLessThan(-55)
    expect(isTouching(engine, box, lift)).toBe(true)
    expect(warn).not.toHaveBeenCalled()

    const rock = create(500, 0, Collider({ outline: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }] }), Body())
    run(1)
    expect(at(rock).y).toBe(0)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})
