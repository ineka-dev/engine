import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'

// A trait is data that a node can have.
const Spin = defineTrait({ speed: 1 }, { name: 'Spin' })

export function setup(engine: Engine): void {
  // A node is a number, with a list of traits.
  createNode(engine, [
    Transform({ x: 320, y: 180 }),
    Shape({ width: 90, height: 90, cornerRadius: 12, color: '#2b7fff' }),
    Spin({ speed: 2 }),
  ])

  // A system runs for each node that has these traits.
  engine.addSystem('step', defineSystem([Transform, Spin], (engine, delta, id, transform, spin) => {
    transform.data.rotation[id] += spin.data.speed[id] * delta
  }), { name: 'spin' })
}
