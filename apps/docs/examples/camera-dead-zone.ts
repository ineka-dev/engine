import type { Engine } from '@ineka/engine'
import { Camera, cameraPlugin } from '@ineka/camera'
import { createNode, getNodeRef, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Display, Shape } from '@ineka/pixi'

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(cameraPlugin())

  for (let i = 0; i < 40; i++) {
    const height = 60 + Math.random() * 180
    createNode(engine, [
      Transform({ x: i * 90 - 1500, y: 300 }),
      Shape({ width: 60, height, anchorY: 1, color: '#2b3445' }),
    ])
  }
  const player = createNode(engine, [
    Transform({ y: 280 }),
    Shape({ width: 30, height: 40, color: '#ffb020' }),
  ])

  // #region camera
  createNode(engine, [Camera({
    target: getNodeRef(engine, player),
    offsetY: -100,
    deadZoneWidth: 240,
  })])
  // #endregion camera

  // The dead zone, drawn on the screen and not in the world.
  createNode(engine, [
    Transform({ x: 320, y: 180 }),
    Shape({ width: 240, height: 340, color: 'transparent', outlineWidth: 2, outlineColor: '#4a90ff' }),
    Display({ fixed: true }),
  ])

  engine.addSystem('fixed-step', (engine, delta) => {
    const direction = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
    engine.get(Transform).data.x[player] += direction * 300 * delta
  }, { name: 'move' })
}
