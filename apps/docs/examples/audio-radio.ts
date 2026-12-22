import type { Engine } from '@ineka/engine'
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { createNode, Transform } from '@ineka/engine'
import { Audio, howlerPlugin, setListener, soundLoader } from '@ineka/howler'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'
import { easeInOutSine, tween } from '@ineka/tween'

const RANGE = 280

export async function setup(engine: Engine): Promise<void> {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(howlerPlugin())
  engine.use(assetsPlugin({ loaders: [soundLoader], basePath: import.meta.env.BASE_URL }))
  await loadAssets(engine, { song: 'sounds/forest.wav' })

  // How far you can hear it.
  createNode(engine, [
    Transform({ x: 320, y: 180 }),
    Shape({ kind: 'circle', width: RANGE * 2, height: RANGE * 2, color: '#1a2130' }),
  ])
  // #region radio
  const radio = createNode(engine, [
    Transform({ x: 320, y: 180 }),
    Shape({ width: 60, height: 40, cornerRadius: 8, color: '#ffb020' }),
    Audio({ asset: 'song', loop: true, autoplay: true, range: RANGE }),
  ])
  const player = createNode(engine, [
    Transform({ x: 120, y: 180 }),
    Shape({ kind: 'circle', width: 32, height: 32, color: '#4a90ff' }),
  ])
  setListener(engine, player)
  // #endregion radio

  const beat = { duration: 0.4, ease: easeInOutSine, repeat: Infinity, yoyo: true }
  tween(engine, radio, Transform, { scaleX: 1.2, scaleY: 1.2 }, beat)
  engine.addSystem('fixed-step', (engine, delta) => {
    const { x, y } = engine.get(Transform).data
    const moveX = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
    const moveY = Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP'))
    x[player] += moveX * 220 * delta
    y[player] += moveY * 220 * delta
  }, { name: 'walk' })
}
