import { actionsPlugin } from '@ineka/actions'
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { cameraPlugin } from '@ineka/camera'
import { collisionPlugin } from '@ineka/collision'
import { editorPlugin } from '@ineka/editor'
import { Engine } from '@ineka/engine'
import { gamepadPlugin } from '@ineka/gamepad'
import { howlerPlugin, soundLoader } from '@ineka/howler'
import { keyboardPlugin } from '@ineka/keyboard'
import { physicsPlugin } from '@ineka/physics'
import { pixiPlugin } from '@ineka/pixi'
import { pointerPlugin } from '@ineka/pointer'
import { switchScene } from '@ineka/scene'
import * as PIXI from 'pixi.js'
import { Gameplay } from './actions'
import { Level } from './scenes/level'

async function main(): Promise<void> {
  const app = new PIXI.Application()
  await app.init({ width: 800, height: 600, backgroundColor: 0x1099BB, antialias: true })
  document.body.appendChild(app.canvas)

  const engine = new Engine()

  // What is seen and heard
  engine.use(pixiPlugin({ app }))
  engine.use(cameraPlugin())
  engine.use(howlerPlugin())
  engine.use(assetsPlugin({ loaders: [soundLoader] }))

  // What the player uses
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(gamepadPlugin())
  engine.use(pointerPlugin())
  engine.use(actionsPlugin([Gameplay]))

  // How things move
  engine.use(collisionPlugin())
  engine.use(physicsPlugin({ gravity: 0 }))

  // Press F2 to open it. Production builds do not contain it.
  engine.use(editorPlugin())

  await loadAssets(engine, { hit: 'hit.wav', break: 'break.wav', lose: 'lose.wav' })
  engine.run()
  await switchScene(engine, Level)
}

main()
