import type { Engine } from '@ineka/engine'
import { Camera, cameraPlugin } from '@ineka/camera'
import { createNode, getNodeRef, Transform } from '@ineka/engine'
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Display, Shape } from '@ineka/pixi'
import { easeInOutSine, tween } from '@ineka/tween'

const WORLD = { x: 0, y: 0, width: 1920, height: 1080 }
const COLORS = ['#7d808633', '#7d80864d', '#7d808666', '#12aebf']

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(cameraPlugin())

  const { width, height } = WORLD
  createNode(engine, [
    Transform(),
    Shape({ width, height, anchorX: 0, anchorY: 0, color: '#7d808614' }),
  ])
  for (let i = 0; i < 70; i++) {
    const size = 20 + Math.random() * 50
    createNode(engine, [
      Transform({ x: Math.random() * WORLD.width, y: Math.random() * WORLD.height }),
      Shape({ width: size, height: size, cornerRadius: 8, color: COLORS[i % 4] }),
    ])
  }
  const player = createNode(engine, [
    Transform({ x: 400, y: 300 }),
    Shape({ kind: 'circle', width: 40, height: 40, color: '#2b90ff' }),
    Display({ z: 1 }),
  ])

  // #region camera
  const SMOOTHING = 0.15
  const camera = createNode(engine, [
    Camera({ target: getNodeRef(engine, player), smoothing: SMOOTHING, bounds: WORLD }),
  ])
  // #endregion camera

  engine.addSystem('fixed-step', (engine, delta) => {
    const { x, y } = engine.get(Transform).data
    const moveX = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
    const moveY = Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP'))
    x[player] = Math.min(width - 20, Math.max(20, x[player] + moveX * 400 * delta))
    y[player] = Math.min(height - 20, Math.max(20, y[player] + moveY * 400 * delta))
  }, { name: 'move' })

  let isFar = false
  engine.addSystem('step', (engine) => {
    if (!isKeyPressed(engine, 'SPACE'))
      return
    isFar = !isFar
    const options = { duration: 0.6, ease: easeInOutSine }
    tween(engine, camera, Camera, { zoom: isFar ? 0.5 : 1 }, options)
  }, { name: 'zoom' })
}
