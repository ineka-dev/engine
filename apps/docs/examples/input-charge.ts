import type { Engine } from '@ineka/engine'
import { createNode, Transform } from '@ineka/engine'
import { isKeyDown, isKeyPressed, isKeyReleased, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

const GROUND = 300

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  createNode(engine, [
    Transform({ x: 320, y: 330 }),
    Shape({ width: 640, height: 60, color: '#2b3445' }),
  ])
  const frog = createNode(engine, [
    Transform({ x: 320, y: GROUND }),
    Shape({ width: 70, height: 60, cornerRadius: 14, color: '#4ade80', anchorY: 1 }),
  ])

  let charge = 0
  let speedY = 0
  engine.addSystem('fixed-step', (engine, delta) => {
    const { y, scaleY } = engine.get(Transform).data
    const { color } = engine.get(Shape).data

    // #region jump
    if (isKeyPressed(engine, 'SPACE'))
      color[frog] = '#ffb020'
    if (isKeyDown(engine, 'SPACE'))
      charge = Math.min(1, charge + delta * 1.5)
    if (isKeyReleased(engine, 'SPACE')) {
      color[frog] = '#4ade80'
      if (y[frog] === GROUND)
        speedY = -250 - charge * 600
      charge = 0
    }
    // #endregion jump

    scaleY[frog] = 1 - charge * 0.6
    speedY += 1600 * delta
    y[frog] = Math.min(GROUND, y[frog] + speedY * delta)
    if (y[frog] === GROUND)
      speedY = 0
  }, { name: 'frog' })
}
