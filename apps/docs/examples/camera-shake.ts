import type { Engine } from '@ineka/engine'
import { Camera, cameraPlugin, shakeCamera } from '@ineka/camera'
import { createNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'
import { easeInQuad, easeOutCubic, sequence, tween, wait } from '@ineka/tween'

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(cameraPlugin())
  createNode(engine, [Transform({ x: 320, y: 180 }), Camera()])

  // Bigger than the view, so that a shake does not show its edges.
  createNode(engine, [
    Transform({ x: 320, y: 350 }),
    Shape({ width: 800, height: 120, color: '#2b3445' }),
  ])
  for (const [x, height] of [[90, 140], [160, 90], [480, 110], [550, 160]]) {
    createNode(engine, [
      Transform({ x, y: 290 }),
      Shape({ width: 44, height, anchorY: 1, color: '#4a90ff' }),
    ])
  }
  const hammer = createNode(engine, [
    Transform({ x: 320, y: 90 }),
    Shape({ width: 130, height: 90, cornerRadius: 10, color: '#f87171' }),
  ])

  let isBusy = false
  engine.addSystem('step', (engine) => {
    if (isBusy || !isKeyPressed(engine, 'SPACE'))
      return
    isBusy = true
    // #region hit
    sequence(engine, [
      () => tween(engine, hammer, Transform, { y: 245 }, { duration: 0.15, ease: easeInQuad }),
      () => {
        shakeCamera(engine, { strength: 20, duration: 0.5, rotation: 0.02 })
        return wait(engine, 0.3)
      },
      () => tween(engine, hammer, Transform, { y: 90 }, { duration: 0.4, ease: easeOutCubic }),
    ], { node: hammer, onComplete: () => isBusy = false })
    // #endregion hit
  }, { name: 'hammer' })
}
