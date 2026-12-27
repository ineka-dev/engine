import type { Engine } from '@ineka/engine'
import { Collider, collisionPlugin } from '@ineka/collision'
import { createNode, Transform } from '@ineka/engine'
import { applyImpulse, Body, physicsPlugin } from '@ineka/physics'
import { Shape } from '@ineka/pixi'
import { getPointer, isPointerPressed, pointerPlugin } from '@ineka/pointer'

// #region pile
const COUNT = 60
const BOUNCE = 0.5
const GRAVITY = 900
const COLORS = ['#a867e8', '#2b90ff', '#12aebf', '#2aab60']

export function setup(engine: Engine): void {
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: GRAVITY }))
  engine.use(pointerPlugin())

  for (let i = 0; i < COUNT; i++) {
    createNode(engine, [
      Transform({ x: 40 + (i * 97) % 560, y: -40 - i * 24 }),
      Shape({ kind: 'circle', width: 28, height: 28, color: COLORS[i % 4] }),
      Collider({ radius: 14 }),
      Body({ bounce: BOUNCE }),
    ])
  }
  // #endregion pile

  // The ground, and a wall at each side of the view.
  for (const [x, y, width, height] of [[320, 350, 640, 20], [-10, 0, 20, 4000], [650, 0, 20, 4000]]) {
    createNode(engine, [
      Transform({ x, y }),
      Shape({ width, height, color: '#7d808640' }),
      Collider({ width, height }),
    ])
  }

  // #region push
  engine.addSystem('step', () => {
    const pointer = getPointer(engine)
    if (!pointer || !isPointerPressed(engine))
      return
    const { x, y } = engine.get(Transform).data
    const { activeNodes, activeNodeCount } = engine.query(Transform, Body)
    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      const [awayX, awayY] = [x[id] - pointer.world.x, y[id] - pointer.world.y]
      const distance = Math.max(20, Math.hypot(awayX, awayY))
      const force = 60000 / distance ** 2
      applyImpulse(engine, id, awayX * force, awayY * force)
    }
  }, { name: 'push away' })
  // #endregion push
}
