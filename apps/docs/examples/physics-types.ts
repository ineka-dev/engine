import type { Engine, NodeId } from '@ineka/engine'
import type { BodyType } from '@ineka/physics'
import { Collider, collisionPlugin } from '@ineka/collision'
import { addTrait, createNode, Transform } from '@ineka/engine'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'
import { Shape, Text } from '@ineka/pixi'

interface Size { width: number, height: number }

function createBox(engine: Engine, x: number, y: number, size: Size, color: string): NodeId {
  const { width, height } = size
  return createNode(engine, [
    Transform({ x, y }),
    Shape({ width, height, color }),
    Collider({ width, height }),
  ])
}

export function setup(engine: Engine): void {
  engine.use(collisionPlugin()).use(physicsPlugin())
  createBox(engine, 320, 340, { width: 640, height: 40 }, '#2b3445')

  function createPlank(x: number, type: BodyType): NodeId {
    const plank = createBox(engine, x, 230, { width: 150, height: 14 }, '#ffb020')
    addTrait(engine, plank, Body, { type })
    createNode(engine, [
      Transform({ x, y: 341 }),
      Text({ text: type, size: 15, color: '#9aa4b5' }),
    ])
    for (const crateX of [x - 25, x + 25])
      addTrait(engine, createBox(engine, crateX, 40, { width: 30, height: 30 }, '#4a90ff'), Body)
    return plank
  }

  createPlank(110, 'dynamic')
  createPlank(530, 'static')
  const lift = createPlank(320, 'kinematic')

  let time = 0
  engine.addSystem('fixed-step', (engine, delta) => {
    time += delta
    engine.get(Velocity).data.y[lift] = -Math.sin(time * 2) * 120
  }, { name: 'lift', before: 'collision' })
}
