import type { Engine } from '@ineka/engine'
import { Collider, collisionPlugin, queryArea } from '@ineka/collision'
import { createNode, Transform } from '@ineka/engine'
import { applyImpulse, Body, physicsPlugin } from '@ineka/physics'
import { Shape } from '@ineka/pixi'
import { getPointer, isPointerPressed, pointerPlugin } from '@ineka/pointer'

const WALLS = [[320, 340, 640, 40], [-20, 0, 40, 2000], [660, 0, 40, 2000]]
const COLORS = ['#4a90ff', '#ffb020', '#4ade80', '#f87171']

export function setup(engine: Engine): void {
  engine.use(pointerPlugin())
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 1000 }))

  // The ground and the two sides. They have no Body: nothing moves them.
  for (const [x, y, width, height] of WALLS) {
    createNode(engine, [
      Transform({ x, y }),
      Shape({ width, height, color: '#2b3445' }),
      Collider({ width, height }),
    ])
  }

  for (let i = 0; i < 30; i++) {
    createNode(engine, [
      Transform({ x: 220 + (i % 6) * 40, y: 303 - Math.floor(i / 6) * 34 }),
      Shape({ width: 34, height: 34, cornerRadius: 4, color: COLORS[i % 4] }),
      Collider({ width: 34, height: 34 }),
      Body(),
    ])
  }

  // #region explosion
  engine.addSystem('fixed-step', () => {
    const pointer = getPointer(engine)
    if (!pointer || !isPointerPressed(engine))
      return
    const { x, y } = pointer.world
    const { data } = engine.get(Transform)
    for (const crate of queryArea(engine, { x, y, radius: 120 })) {
      const angle = Math.atan2(data.y[crate] - y, data.x[crate] - x)
      applyImpulse(engine, crate, Math.cos(angle) * 500, Math.sin(angle) * 500 - 200)
    }
  }, { name: 'explosion', before: 'collision' })
  // #endregion explosion
}
