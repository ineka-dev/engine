import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'

const Patrol = defineTrait({ from: 0, to: 0, speed: 100, isBack: false }, { name: 'Patrol' })

const patrolSystem = defineSystem([Transform, Patrol], (engine, delta, id, transform, patrol) => {
  const { x } = transform.data
  const { from, to, speed, isBack } = patrol.data
  x[id] += (isBack[id] ? -speed[id] : speed[id]) * delta
  if (x[id] > to[id])
    isBack[id] = 1
  if (x[id] < from[id])
    isBack[id] = 0
})

export function setup(engine: Engine): void {
  createNode(engine, [
    Transform({ x: 100, y: 120 }),
    Shape({ width: 40, height: 40, cornerRadius: 8, color: '#f87171' }),
    Patrol({ from: 100, to: 540, speed: 160 }),
  ])
  // A platform can patrol too.
  createNode(engine, [
    Transform({ x: 200, y: 240 }),
    Shape({ width: 130, height: 16, cornerRadius: 4, color: '#4a90ff' }),
    Patrol({ from: 200, to: 440, speed: 80 }),
  ])
  engine.addSystem('fixed-step', patrolSystem, { name: 'patrol' })
}
