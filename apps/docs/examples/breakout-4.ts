import type { Engine, NodeId } from '@ineka/engine'
import { Collider, collisionPlugin, forEachContactStarted } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'
import { Shape } from '@ineka/pixi'

const WIDTH = 640
const HEIGHT = 360

const Paddle = defineTrait({ speed: 450 }, { name: 'Paddle' })
const Ball = defineTrait({ isHeld: true }, { name: 'Ball' })
const Brick = defineTrait({}, { name: 'Brick' })

const paddleSystem = defineSystem([Transform, Paddle], (engine, delta, id, transform, paddle) => {
  const { x } = transform.data
  const { speed } = paddle.data
  if (isKeyDown(engine, 'LEFT'))
    x[id] -= speed[id] * delta
  if (isKeyDown(engine, 'RIGHT'))
    x[id] += speed[id] * delta
  x[id] = Math.max(45, Math.min(WIDTH - 45, x[id]))
})

// #region ball
const BALL_SPEED = 330

/** An angle of 0 goes straight up. */
function shoot(engine: Engine, ball: NodeId, angle: number): void {
  const velocity = engine.get(Velocity).data
  velocity.x[ball] = Math.sin(angle) * BALL_SPEED
  velocity.y[ball] = -Math.cos(angle) * BALL_SPEED
}

const ballSystem = defineSystem([Ball, Transform, Velocity], (engine, delta, id, ball, transform, velocity) => {
  const { isHeld } = ball.data
  const { x, y } = transform.data
  if (y[id] > HEIGHT + 20)
    isHeld[id] = 1
  if (!isHeld[id])
    return

  const paddle = engine.query(Paddle).activeNodes[0]
  x[id] = x[paddle]
  y[id] = y[paddle] - 15
  velocity.data.x[id] = 0
  velocity.data.y[id] = 0
  if (isKeyPressed(engine, 'SPACE')) {
    isHeld[id] = 0
    shoot(engine, id, 0.4)
  }
})
// #endregion ball

function createWall(engine: Engine, x: number, y: number, width: number, height: number): void {
  createNode(engine, [Transform({ x, y }), Collider({ width, height })])
}

const ROWS = ['#f87171', '#ffb020', '#4ade80', '#4a90ff']

function createBricks(engine: Engine): void {
  ROWS.forEach((color, row) => {
    for (let column = 0; column < 9; column++) {
      createNode(engine, [
        Brick(),
        Transform({ x: 56 + column * 66, y: 50 + row * 24 }),
        Shape({ width: 60, height: 18, cornerRadius: 4, color }),
        Collider({ width: 60, height: 18 }),
      ])
    }
  })
}

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin())
  engine.use(physicsPlugin({ gravity: 0 }))

  createNode(engine, [
    Paddle(),
    Transform({ x: WIDTH / 2, y: HEIGHT - 25 }),
    Shape({ width: 90, height: 14, cornerRadius: 7, color: '#d5dbe6' }),
    Collider({ width: 90, height: 14 }),
  ])

  createNode(engine, [
    Ball(),
    Transform({ x: WIDTH / 2, y: HEIGHT - 60 }),
    Shape({ kind: 'circle', width: 14, height: 14, color: '#ffb020' }),
    Collider({ radius: 7 }),
    Body({ bounce: 1, friction: 0, lockRotation: true }),
    Velocity(),
  ])

  createBricks(engine)
  createWall(engine, WIDTH / 2, -50, WIDTH, 100)
  createWall(engine, -50, HEIGHT / 2, 100, HEIGHT)
  createWall(engine, WIDTH + 50, HEIGHT / 2, 100, HEIGHT)

  engine.addSystem('fixed-step', paddleSystem, { name: 'paddle', before: 'collision' })

  engine.addSystem('fixed-step', (engine) => {
    forEachContactStarted(engine, Ball, Brick, (ball, brick) => {
      destroyNode(engine, brick)
    })

    // #region aim
    // From -1 at the left end of the paddle to 1 at its right end.
    forEachContactStarted(engine, Ball, Paddle, (ball, paddle) => {
      const { x } = engine.get(Transform).data
      shoot(engine, ball, (x[ball] - x[paddle]) / 45)
    })
    // #endregion aim
  }, { name: 'rules', after: 'physics' })
  engine.addSystem('fixed-step', ballSystem, { name: 'ball', after: 'rules' })
}
