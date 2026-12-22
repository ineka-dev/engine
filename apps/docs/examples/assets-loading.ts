import type { AssetLoader, Engine } from '@ineka/engine'
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { createNode, destroyNode, Transform } from '@ineka/engine'
import { Shape, Text } from '@ineka/pixi'

// It stands for real files, and takes its time so that you see the bar.
const slowLoader: AssetLoader<string> = {
  extensions: ['slow'],
  load: url => new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 2500, url)),
}

export function setup(engine: Engine): void {
  engine.use(assetsPlugin({ loaders: [slowLoader] }))
  // It fails if the player leaves before the end.
  start(engine).catch(error => console.warn(String(error)))
}

async function start(engine: Engine): Promise<void> {
  const files: Record<string, string> = {}
  for (let i = 0; i < 12; i++)
    files[`file${i}`] = `${i}.slow`

  const back = createNode(engine, [
    Transform({ x: 120, y: 190 }),
    Shape({ width: 400, height: 16, anchorX: 0, color: '#2b3445' }),
  ])
  const bar = createNode(engine, [
    Transform({ x: 120, y: 190 }),
    Shape({ width: 0, height: 16, anchorX: 0, color: '#4a90ff' }),
  ])
  const label = createNode(engine, [
    Transform({ x: 320, y: 150 }),
    Text({ size: 18, color: '#9aa4b5' }),
  ])

  // #region load
  await loadAssets(engine, files, {
    onProgress: (done, total) => {
      engine.get(Shape).data.width[bar] = 400 * done / total
      engine.get(Text).data.text[label] = `${done} of ${total} files`
    },
  })
  // #endregion load

  destroyNode(engine, back)
  destroyNode(engine, bar)
  engine.get(Text).data.text[label] = 'Ready to play'
}
