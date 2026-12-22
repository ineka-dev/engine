import type { Engine } from '@ineka/engine'
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { createNode, Transform } from '@ineka/engine'
import { howlerPlugin, playSound, soundLoader } from '@ineka/howler'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape, Text } from '@ineka/pixi'
import { easeOutBack, tween } from '@ineka/tween'

const PADS = [
  { key: 'LEFT', label: '←', sound: 'hit', color: '#4a90ff' },
  { key: 'DOWN', label: '↓', sound: 'break', color: '#ffb020' },
  { key: 'RIGHT', label: '→', sound: 'lose', color: '#f87171' },
] as const

export async function setup(engine: Engine): Promise<void> {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(howlerPlugin())
  engine.use(assetsPlugin({ loaders: [soundLoader], basePath: import.meta.env.BASE_URL }))
  await loadAssets(engine, {
    hit: 'sounds/hit.wav',
    break: 'sounds/break.wav',
    lose: 'sounds/lose.wav',
  })

  PADS.forEach(({ key, label, sound, color }, i) => {
    const pad = createNode(engine, [
      Transform({ x: 140 + i * 180, y: 180 }),
      Shape({ width: 140, height: 140, cornerRadius: 20, color }),
      Text({ text: `${label}\n${sound}`, size: 26, color: '#10141c' }),
    ])
    engine.addSystem('step', (engine) => {
      if (!isKeyPressed(engine, key))
        return
      playSound(engine, sound, { rate: 0.8 + Math.random() * 0.4 })
      const { scaleX, scaleY } = engine.get(Transform).data
      scaleX[pad] = scaleY[pad] = 0.8
      const options = { duration: 0.3, ease: easeOutBack }
      tween(engine, pad, Transform, { scaleX: 1, scaleY: 1 }, options)
    }, { name: `pad-${sound}` })
  })
}
