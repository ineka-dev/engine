import type { Engine, NodeId } from '@ineka/engine'
import { addChild, createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'

const Spin = defineTrait({ speed: 1 }, { name: 'Spin' })

function createCircle(engine: Engine, parent: NodeId, x: number, size: number, color: string, speed: number): NodeId {
  const circle = createNode(engine, [
    Transform({ x }),
    Shape({ kind: 'circle', width: size, height: size, color }),
    Spin({ speed }),
  ])
  addChild(engine, parent, circle)
  return circle
}

export function setup(engine: Engine): void {
  const center = createNode(engine, [Transform({ x: 320, y: 180 })])
  addChild(engine, engine.rootNode, center)

  const sun = createCircle(engine, center, 0, 70, '#ffb020', 0.6)
  const planet = createCircle(engine, sun, 120, 28, '#4a90ff', 2)
  createCircle(engine, planet, 34, 10, '#d5dbe6', 0)

  engine.addSystem('step', defineSystem([Transform, Spin], (engine, delta, id, transform, spin) => {
    transform.data.rotation[id] += spin.data.speed[id] * delta
  }), { name: 'spin' })
}
