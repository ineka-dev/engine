import type { Engine } from '@ineka/engine'
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { createNode, Transform } from '@ineka/engine'
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape, Sprite, SpriteAnimation, spritesheetLoader } from '@ineka/pixi'
import * as PIXI from 'pixi.js'

const GROUND = 290

export async function setup(engine: Engine): Promise<void> {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(assetsPlugin({ basePath: import.meta.env.BASE_URL }))

  // A test has no screen, and no image to load.
  if (engine.context.pixi) {
    PIXI.TextureStyle.defaultOptions.scaleMode = 'nearest' // Sharp pixels
    await loadAssets(engine, {
      hero: { src: 'sprites/hero.json', loader: spritesheetLoader },
    })
  }

  createNode(engine, [
    Transform({ x: 320, y: 325 }),
    Shape({ width: 640, height: 70, color: '#7d808640' }),
  ])
  const hero = createNode(engine, [
    Transform({ x: 320, y: GROUND, scaleX: 6, scaleY: 6 }),
    Sprite({ anchorY: 1 }), // Its feet are at the position of the node.
    SpriteAnimation({ sheet: 'hero', animation: 'idle' }),
  ])

  let speedY = 0
  engine.addSystem('fixed-step', (engine, delta) => {
    const { x, y } = engine.get(Transform).data
    const direction = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
    if (isKeyPressed(engine, 'SPACE') && y[hero] === GROUND)
      speedY = -620
    speedY += 1800 * delta
    x[hero] = Math.min(600, Math.max(40, x[hero] + direction * 240 * delta))
    y[hero] = Math.min(GROUND, y[hero] + speedY * delta)

    // #region animation
    const { animation, fps } = engine.get(SpriteAnimation).data
    animation[hero] = y[hero] < GROUND ? 'jump' : direction ? 'run' : 'idle'
    fps[hero] = direction ? 10 : 2
    if (direction)
      engine.get(Sprite).data.flipX[hero] = Number(direction < 0)
    // #endregion animation
  }, { name: 'hero' })
}
