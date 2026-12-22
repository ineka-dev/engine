import type { Engine } from '@ineka/engine'
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { createNode, Transform } from '@ineka/engine'
import { howlerPlugin, isMuted, playMusic, setMuted, setVolume, soundLoader } from '@ineka/howler'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape, Text } from '@ineka/pixi'

const PLACES = [
  { name: 'forest', color: '#2f9e5b' },
  { name: 'cave', color: '#2b3445' },
]

export async function setup(engine: Engine): Promise<void> {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(howlerPlugin())
  engine.use(assetsPlugin({ loaders: [soundLoader], basePath: import.meta.env.BASE_URL }))
  await loadAssets(engine, { forest: 'sounds/forest.wav', cave: 'sounds/cave.wav' })

  const place = createNode(engine, [
    Transform({ x: 320, y: 180 }),
    Shape({ width: 640, height: 360 }),
    Text({ size: 32 }),
  ])
  let current = 0
  const enter = (next: number): void => {
    current = next
    engine.get(Shape).data.color[place] = PLACES[next].color
    playMusic(engine, PLACES[next].name, { fade: 2 })
  }
  setVolume(engine, 0.6, 'music')
  enter(0)

  engine.addSystem('step', (engine) => {
    if (isKeyPressed(engine, 'SPACE'))
      enter(1 - current)
    if (isKeyPressed(engine, 'M'))
      setMuted(engine, !isMuted(engine))
    const { name } = PLACES[current]
    engine.get(Text).data.text[place] = isMuted(engine) ? `${name} (muted)` : name
  }, { name: 'places' })
}
