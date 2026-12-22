import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { Sprite } from '@ineka/pixi'

// A trait is data that a node can have.
const Wobble = defineTrait({ speed: 1, time: 0 }, { name: 'Wobble' })

export function setup(engine: Engine): void {
  // A node is a number, with a list of traits.
  createNode(engine, [
    Transform({ x: 320, y: 190, scaleX: 3, scaleY: 3 }),
    Sprite({ texture: 'ino' }),
    Wobble({ speed: 6 }),
  ])

  // A system runs for each node that has these traits.
  engine.addSystem('step', defineSystem([Transform, Wobble], (engine, delta, id, transform, wobble) => {
    wobble.data.time[id] += delta * wobble.data.speed[id]
    transform.data.rotation[id] = Math.sin(wobble.data.time[id]) * 0.2
  }), { name: 'wobble' })
}
