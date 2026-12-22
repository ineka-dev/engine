import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

const WIDTH = 640
const HEIGHT = 360

const Paddle = defineTrait({ speed: 450 }, { name: 'Paddle' })

const paddleSystem = defineSystem([Transform, Paddle], (engine, delta, id, transform, paddle) => {
  const { x } = transform.data
  const { speed } = paddle.data
  if (isKeyDown(engine, 'LEFT'))
    x[id] -= speed[id] * delta
  if (isKeyDown(engine, 'RIGHT'))
    x[id] += speed[id] * delta
  x[id] = Math.max(45, Math.min(WIDTH - 45, x[id]))
})

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))

  createNode(engine, [
    Paddle(),
    Transform({ x: WIDTH / 2, y: HEIGHT - 25 }),
    Shape({ width: 90, height: 14, cornerRadius: 7, color: '#d5dbe6' }),
  ])

  engine.addSystem('fixed-step', paddleSystem, { name: 'paddle' })
}
