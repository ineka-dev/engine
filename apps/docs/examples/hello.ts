import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'

// A trait is data that a node can have.
const Spin = defineTrait({ speed: 1 }, { name: 'Spin' })

const COLORS = ['#a867e8', '#2b90ff', '#12aebf', '#2aab60']

export function setup(engine: Engine): void {
  // A node is a number, with a list of traits.
  COLORS.forEach((color, i) => createNode(engine, [
    Transform({ x: 155 + i * 110, y: 180 }),
    Shape({ width: 60, height: 60, cornerRadius: 14, color }),
    Spin({ speed: 1 + i }),
  ]))

  // A system runs for each node that has these traits.
  engine.addSystem('step', defineSystem([Transform, Spin], (engine, delta, id, transform, spin) => {
    transform.data.rotation[id] += spin.data.speed[id] * delta
  }), { name: 'spin' })
}
