import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'
import { getPointer, isPointerDown, pointerPlugin } from '@ineka/pointer'

// #region walker
const Walker = defineTrait({ targetX: 320, targetY: 180, speed: 260 }, { name: 'Walker' })

const walkerSystem = defineSystem([Walker, Transform], (engine, delta, id, walker, transform) => {
  const { targetX, targetY, speed } = walker.data
  const { x, y } = transform.data
  const pointer = getPointer(engine)
  if (pointer && isPointerDown(engine)) {
    targetX[id] = pointer.world.x
    targetY[id] = pointer.world.y
  }

  const distanceX = targetX[id] - x[id]
  const distanceY = targetY[id] - y[id]
  const distance = Math.hypot(distanceX, distanceY)
  const step = speed[id] * delta
  // The last step stops on the target, and does not go past it.
  const part = distance > step ? step / distance : 1
  x[id] += distanceX * part
  y[id] += distanceY * part
})
// #endregion walker

export function setup(engine: Engine): void {
  engine.use(pointerPlugin())
  createNode(engine, [
    Walker(),
    Transform({ x: 320, y: 180 }),
    Shape({ kind: 'circle', width: 32, height: 32, color: '#4ade80' }),
  ])
  engine.addSystem('fixed-step', walkerSystem, { name: 'walker' })
}
