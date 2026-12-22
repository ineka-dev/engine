import type { SystemFunction } from '@ineka/engine'
import { getActionVector } from '@ineka/actions'
import { defineSystem, Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'
import { Gameplay } from '../actions'
import { PADDLE_WIDTH } from '../nodes/paddle'
import { Paddle } from '../traits'

const SPEED = 500

/** Sets the speed of the paddle. The physics moves it. */
export function paddleSystem(screenWidth: number): SystemFunction {
  return defineSystem([Transform, Velocity, Paddle], (engine, delta, id, transform, velocity) => {
    const x = transform.data.x[id]
    const target = x + getActionVector(engine, Gameplay.move).x * SPEED * delta
    // Never faster than what brings it to the edge of the screen.
    const reachable = Math.min(screenWidth - PADDLE_WIDTH / 2, Math.max(PADDLE_WIDTH / 2, target))
    velocity.data.x[id] = (reachable - x) / delta
  })
}
