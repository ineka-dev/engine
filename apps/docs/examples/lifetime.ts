import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'

const Falling = defineTrait({ speed: 0 }, { name: 'Falling' })
const Lifetime = defineTrait({ seconds: 2 }, { name: 'Lifetime' })

const fallSystem = defineSystem([Transform, Falling], (engine, delta, id, transform, falling) => {
  falling.data.speed[id] += 400 * delta
  transform.data.y[id] += falling.data.speed[id] * delta
})

const lifetimeSystem = defineSystem([Lifetime], (engine, delta, id, lifetime) => {
  lifetime.data.seconds[id] -= delta
  if (lifetime.data.seconds[id] <= 0)
    destroyNode(engine, id)
})

export function setup(engine: Engine): void {
  let wait = 0
  engine.addSystem('fixed-step', (engine, delta) => {
    wait -= delta
    if (wait > 0)
      return
    wait = 0.1
    createNode(engine, [
      Transform({ x: 40 + Math.random() * 560, y: -10 }),
      Shape({ width: 16, height: 16, color: '#4a90ff' }),
      Falling(),
      Lifetime({ seconds: 1.5 }),
    ])
  }, { name: 'rain' })
  engine.addSystem('fixed-step', fallSystem, { name: 'fall' })
  engine.addSystem('fixed-step', lifetimeSystem, { name: 'lifetime' })
}
