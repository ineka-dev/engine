import type { Engine } from '@ineka/engine'
import { Camera, shakeCamera } from '@ineka/camera'
import { Collider, forEachContactStarted } from '@ineka/collision'
import { addCommand } from '@ineka/editor'
import { addChild, createNode, destroyNode, Name, removeTrait, Transform } from '@ineka/engine'
import { playSound } from '@ineka/howler'
import { Velocity } from '@ineka/physics'
import { Display, Text } from '@ineka/pixi'
import { defineScene, restartScene, spawnPrefab } from '@ineka/scene'
import { easeInBack, tween } from '@ineka/tween'
import { BallPrefab } from '../nodes/ball'
import { createBricks } from '../nodes/brick'
import { PaddlePrefab } from '../nodes/paddle'
import { createWalls } from '../nodes/walls'
import { aimSystem, launchSystem } from '../systems/ball'
import { paddleSystem } from '../systems/paddle'
import { Ball, Brick, DeathZone } from '../traits'

const WIDTH = 800
const HEIGHT = 600

/**
 * Everything created here goes away with the scene: its nodes, and its systems.
 * To play again is only to restart it.
 */
export const Level = defineScene({
  name: 'level',
  enter(engine: Engine) {
    let score = 0
    let lives = 3

    createWalls(engine, WIDTH, HEIGHT)
    createBricks(engine, WIDTH)
    spawnPrefab(engine, PaddlePrefab, [Transform({ x: WIDTH / 2, y: HEIGHT - 30 })])
    spawnPrefab(engine, BallPrefab)

    addChild(engine, engine.rootNode, createNode(engine, [Name({ value: 'Camera' }), Transform({ x: WIDTH / 2, y: HEIGHT / 2 }), Camera()]))
    const hud = createNode(engine, [
      Name({ value: 'Score' }),
      Transform({ x: 16, y: 12 }),
      Text({ size: 18, anchorX: 0, anchorY: 0 }),
      Display({ fixed: true }),
    ])
    addChild(engine, engine.rootNode, hud)
    const showScore = (): void => {
      engine.get(Text).data.text[hud] = `Score ${score}   Lives ${lives}   Space or click to launch`
    }
    showScore()

    // For us, in the editor: Ctrl+K, or the console. They are not in the released game.
    addCommand(engine, 'win', () => void restartScene(engine), { description: 'Win the level' })
    addCommand(engine, 'addLives', (count = 1) => {
      lives += count
      showScore()
    }, { description: 'Add lives' })
    addCommand(engine, 'setBallSpeed', (factor: number) => {
      const { data } = engine.get(Velocity)
      for (const ball of engine.query(Ball, Velocity).activeNodes.slice(0, engine.query(Ball, Velocity).activeNodeCount)) {
        data.x[ball] *= factor
        data.y[ball] *= factor
      }
    }, { description: 'Multiply the speed of the ball' })

    engine.addSystem('fixed-step', paddleSystem(WIDTH), { name: 'paddle', before: 'collision' })
    // Once the physics has moved the paddle, or the ball would be one step behind.
    engine.addSystem('fixed-step', launchSystem, { name: 'launch', after: 'physics' })
    // After the physics: a ball has to bounce on a brick before the brick goes.
    engine.addSystem('fixed-step', aimSystem, { name: 'aim', after: 'physics' })

    engine.addSystem('fixed-step', () => {
      forEachContactStarted(engine, Ball, Collider, () => playSound(engine, 'hit', { volume: 0.4 }))

      forEachContactStarted(engine, Ball, Brick, (_, brick) => {
        score += 10
        showScore()
        playSound(engine, 'break', { volume: 0.5 })
        // It no longer counts, but is still seen shrinking.
        removeTrait(engine, brick, Brick)
        removeTrait(engine, brick, Collider)
        tween(engine, brick, Transform, { scaleX: 0, scaleY: 0 }, {
          duration: 0.2,
          ease: easeInBack,
          onComplete: () => destroyNode(engine, brick),
        })
      })

      forEachContactStarted(engine, Ball, DeathZone, (ball) => {
        lives--
        showScore()
        playSound(engine, 'lose')
        shakeCamera(engine, { strength: 12, duration: 0.4 })
        const { data } = engine.get(Velocity)
        data.x[ball] = data.y[ball] = 0
        engine.get(Ball).data.isHeld[ball] = 1
        // It goes back to the paddle at once, without crossing the screen.
        launchSystem(engine)
        engine.snap(ball)
      })

      if (lives === 0 || engine.query(Brick).activeNodeCount === 0)
        void restartScene(engine)
    }, { name: 'rules', after: 'aim' })
  },
})
