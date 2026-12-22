import type { Engine, NodeId } from '@ineka/engine'
import { isActionPressed } from '@ineka/actions'
import { forEachContactStarted } from '@ineka/collision'
import { Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'
import { Gameplay } from '../actions'
import { BALL_RADIUS } from '../nodes/ball'
import { PADDLE_WIDTH } from '../nodes/paddle'
import { Ball, Paddle } from '../traits'

const SPEED = 420
/** From straight up, at the ends of the paddle. */
const MAX_ANGLE = Math.PI / 3

/** Keeps the ball on the paddle until the player launches it. */
export function launchSystem(engine: Engine): void {
  const { data } = engine.get(Transform)
  const { isHeld } = engine.get(Ball).data
  const balls = engine.query(Transform, Velocity, Ball)
  const paddles = engine.query(Transform, Paddle)
  if (paddles.activeNodeCount === 0)
    return
  const paddle = paddles.activeNodes[0]

  for (let i = 0; i < balls.activeNodeCount; i++) {
    const ball = balls.activeNodes[i]
    if (!isHeld[ball])
      continue
    data.x[ball] = data.x[paddle]
    data.y[ball] = data.y[paddle] - 12 - BALL_RADIUS
    if (isActionPressed(engine, Gameplay.launch)) {
      isHeld[ball] = 0
      setDirection(engine, ball, Math.PI / 8)
    }
  }
}

/** The player aims with the part of the paddle that hits the ball. */
export function aimSystem(engine: Engine): void {
  const { data } = engine.get(Transform)
  forEachContactStarted(engine, Ball, Paddle, (ball, paddle) => {
    const offset = (data.x[ball] - data.x[paddle]) / (PADDLE_WIDTH / 2)
    setDirection(engine, ball, Math.max(-1, Math.min(1, offset)) * MAX_ANGLE)
  })
}

function setDirection(engine: Engine, ball: NodeId, angle: number): void {
  const { data } = engine.get(Velocity)
  data.x[ball] = Math.sin(angle) * SPEED
  data.y[ball] = -Math.cos(angle) * SPEED
}
