import type { Engine } from '@ineka/engine'
import { collisionPlugin } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { physicsPlugin, Velocity } from '@ineka/physics'
import { Shape } from '@ineka/pixi'

const COLORS = ['#4a90ff', '#ffb020', '#4ade80', '#f87171']
const Rocket = defineTrait({ fuse: 0.9 }, { name: 'Rocket' })
const Spark = defineTrait({ life: 1 }, { name: 'Spark' })

// #region explode
const rocketSystem = defineSystem([Rocket, Transform], (engine, delta, id, rocket, transform) => {
  rocket.data.fuse[id] -= delta
  if (rocket.data.fuse[id] > 0)
    return

  const [x, y] = [transform.data.x[id], transform.data.y[id]]
  const color = COLORS[Math.floor(Math.random() * COLORS.length)]
  destroyNode(engine, id)
  for (let i = 0; i < 40; i++) {
    const angle = i / 40 * Math.PI * 2
    const speed = 60 + Math.random() * 120
    createNode(engine, [
      Spark(),
      Transform({ x, y }),
      Velocity({ x: Math.cos(angle) * speed, y: Math.sin(angle) * speed }),
      Shape({ width: 5, height: 5, color }),
    ])
  }
})
// #endregion explode

const sparkSystem = defineSystem([Spark, Transform], (engine, delta, id, spark, transform) => {
  const { life } = spark.data
  life[id] -= delta
  transform.data.scaleX[id] = transform.data.scaleY[id] = Math.max(0, life[id])
  if (life[id] <= 0)
    destroyNode(engine, id)
})

export function setup(engine: Engine): void {
  engine.use(collisionPlugin()).use(physicsPlugin())

  let wait = 0
  engine.addSystem('fixed-step', (engine, delta) => {
    wait -= delta
    if (wait > 0)
      return
    wait = 0.45
    createNode(engine, [
      Rocket({ fuse: 0.6 + Math.random() * 0.4 }),
      Transform({ x: 80 + Math.random() * 480, y: 370 }),
      Velocity({ x: Math.random() * 80 - 40, y: -320 }),
      Shape({ width: 4, height: 14, color: '#d5dbe6' }),
    ])
  }, { name: 'launch' })
  engine.addSystem('fixed-step', rocketSystem, { name: 'rockets', after: 'physics' })
  engine.addSystem('fixed-step', sparkSystem, { name: 'sparks', after: 'physics' })
}
