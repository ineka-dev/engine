import type { Engine, NodeId } from '@ineka/engine'
import { Collider, collisionPlugin, forEachContactStarted } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'
import { Shape, Text } from '@ineka/pixi'
import { defineScene, restartScene, switchScene } from '@ineka/scene'

const WIDTH = 640
const HEIGHT = 360

// #region paddle
const Paddle = defineTrait({ speed: 450 }, { name: 'Paddle' })

const paddleSystem = defineSystem([Transform, Paddle], (engine, delta, id, transform, paddle) => {
  const { x } = transform.data
  const direction = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
  x[id] += direction * paddle.data.speed[id] * delta
  x[id] = Math.max(45, Math.min(WIDTH - 45, x[id]))
})

function createPaddle(engine: Engine): void {
  createNode(engine, [
    Paddle(),
    Transform({ x: WIDTH / 2, y: HEIGHT - 25 }),
    Shape({ width: 90, height: 14, cornerRadius: 7, color: '#2b90ff' }),
    Collider({ width: 90, height: 14 }),
  ])
}
// #endregion paddle

// #region ball
const Ball = defineTrait({ isHeld: true }, { name: 'Ball' })
const BALL_SPEED = 330

function createBall(engine: Engine): void {
  createNode(engine, [
    Ball(),
    Transform({ x: WIDTH / 2, y: HEIGHT - 40 }),
    Shape({ kind: 'circle', width: 14, height: 14, color: '#2b90ff' }),
    Collider({ radius: 7 }),
    Body({ bounce: 1, friction: 0, lockRotation: true }),
  ])
}

/** An angle of 0 goes straight up. */
function shoot(engine: Engine, ball: NodeId, angle: number): void {
  const { x, y } = engine.get(Velocity).data
  x[ball] = Math.sin(angle) * BALL_SPEED
  y[ball] = -Math.cos(angle) * BALL_SPEED
}

const ballSystem = defineSystem([Ball, Transform], (engine, delta, id, ball, transform) => {
  const { x, y } = transform.data
  if (!ball.data.isHeld[id])
    return
  const paddle = engine.query(Paddle).activeNodes[0]
  x[id] = x[paddle]
  y[id] = y[paddle] - 15
  if (isKeyPressed(engine, 'SPACE')) {
    ball.data.isHeld[id] = 0
    shoot(engine, id, 0.4)
  }
})
// #endregion ball

// #region walls
function createWalls(engine: Engine): void {
  const walls = [
    { x: WIDTH / 2, y: -50, width: WIDTH, height: 100 },
    { x: -50, y: HEIGHT / 2, width: 100, height: HEIGHT },
    { x: WIDTH + 50, y: HEIGHT / 2, width: 100, height: HEIGHT },
  ]
  for (const { x, y, width, height } of walls)
    createNode(engine, [Transform({ x, y }), Collider({ width, height })])
}
// #endregion walls

// #region bricks
const Brick = defineTrait({}, { name: 'Brick' })
const ROWS = ['#a867e8', '#2b90ff', '#12aebf', '#2aab60']

function createBricks(engine: Engine): void {
  ROWS.forEach((color, row) => {
    for (let column = 0; column < 9; column++) {
      createNode(engine, [
        Brick(),
        Transform({ x: 56 + column * 66, y: 56 + row * 24 }),
        Shape({ width: 60, height: 18, cornerRadius: 4, color }),
        Collider({ width: 60, height: 18 }),
      ])
    }
  })
}
// #endregion bricks

// #region level
const Level = defineScene({
  name: 'level',
  enter(engine) {
    let score = 0
    let lives = 3
    const label = createNode(engine, [
      Transform({ x: 26, y: 22 }),
      Text({ size: 15, font: 'Inter, sans-serif', color: '#7d8086', anchorX: 0 }),
    ])
    createPaddle(engine)
    createBall(engine)
    createWalls(engine)
    createBricks(engine)

    engine.addSystem('fixed-step', paddleSystem, { name: 'paddle', before: 'collision' })
    engine.addSystem('fixed-step', ballSystem, { name: 'ball', before: 'collision' })
    engine.addSystem('fixed-step', () => {
      forEachContactStarted(engine, Ball, Brick, (_, brick) => {
        destroyNode(engine, brick)
        score += 10
      })
      // From -1 at the left end of the paddle to 1 at its right end.
      const { x, y } = engine.get(Transform).data
      const { isHeld } = engine.get(Ball).data
      forEachContactStarted(engine, Ball, Paddle, (ball, paddle) => {
        if (!isHeld[ball])
          shoot(engine, ball, (x[ball] - x[paddle]) / 45)
      })

      const ball = engine.query(Ball).activeNodes[0]
      if (y[ball] > HEIGHT + 20) {
        lives--
        isHeld[ball] = 1
      }
      engine.get(Text).data.text[label] = `Score ${score}   Lives ${lives}`
      if (lives === 0 || engine.query(Brick).activeNodeCount === 0)
        void restartScene(engine)
    }, { name: 'rules', after: 'physics' })
  },
})
// #endregion level

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 0 }))
  void switchScene(engine, Level)
}
