import type { AssetLoader, Engine } from '@ineka/engine'
import { assetsPlugin, loadAssets, unloadAssets } from '@ineka/assets'
import { createNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Display, Shape, Text } from '@ineka/pixi'

// #region levels
const LEVELS: Record<string, string>[] = [
  { hero: 'hero.slow', forest: 'forest.slow', wolf: 'wolf.slow' },
  { hero: 'hero.slow', cave: 'cave.slow', bat: 'bat.slow' },
]

async function goTo(engine: Engine, next: number): Promise<void> {
  await loadAssets(engine, LEVELS[next], { group: `level${next}` })
  unloadAssets(engine, `level${1 - next}`)
}
// #endregion levels

// It stands for real files.
const slowLoader: AssetLoader<string> = {
  extensions: ['slow'],
  load: url => new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 900, url)),
}

export async function setup(engine: Engine): Promise<void> {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(assetsPlugin({ loaders: [slowLoader] }))

  const title = createNode(engine, [Transform({ x: 320, y: 90 }), Text({ size: 22 })])
  const cards = ['forest', 'wolf', 'hero', 'cave', 'bat'].map((name, i) => {
    const color = name === 'hero' ? '#ffb020' : '#4a90ff'
    const card = createNode(engine, [
      Transform({ x: 80 + i * 120, y: 200 }),
      Shape({ width: 100, height: 100, cornerRadius: 12, color }),
      Text({ text: name, size: 18 }),
      Display(),
    ])
    return { name, card }
  })

  let level = 0
  let isLoading = false
  const go = async (next: number): Promise<void> => {
    level = next
    isLoading = true
    await goTo(engine, next)
    isLoading = false
  }
  await go(0)

  engine.addSystem('step', (engine) => {
    if (!isLoading && isKeyPressed(engine, 'SPACE'))
      go(1 - level).catch(error => console.warn(String(error)))
    engine.get(Text).data.text[title] = isLoading ? `Loading level ${level + 1}` : `Level ${level + 1}`
    for (const { name, card } of cards)
      engine.get(Display).data.alpha[card] = engine.context.assets?.get(name) ? 1 : 0.2
  }, { name: 'levels' })
}
