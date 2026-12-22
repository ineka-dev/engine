import type { Engine } from '@ineka/engine'
import { actionsPlugin, defineActions, getActionVector } from '@ineka/actions'
import { Collider, collisionPlugin, moveAndSlide } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { gamepadPlugin } from '@ineka/gamepad'
import { keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

const Gameplay = defineActions('gameplay', {
  move: {
    left: ['keyboard:KeyA', 'keyboard:ArrowLeft', 'gamepad:LEFT_X-'],
    right: ['keyboard:KeyD', 'keyboard:ArrowRight', 'gamepad:LEFT_X+'],
    up: ['keyboard:KeyW', 'keyboard:ArrowUp', 'gamepad:LEFT_Y-'],
    down: ['keyboard:KeyS', 'keyboard:ArrowDown', 'gamepad:LEFT_Y+'],
  },
})

// #region player
const Player = defineTrait({ speed: 220 }, { name: 'Player' })

const playerSystem = defineSystem([Player], (engine, delta, id, player) => {
  const { x, y } = getActionVector(engine, Gameplay.move)
  const distance = player.data.speed[id] * delta
  moveAndSlide(engine, id, x * distance, y * distance)
})
// #endregion player

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(gamepadPlugin())
  engine.use(actionsPlugin([Gameplay]))
  engine.use(collisionPlugin())

  createNode(engine, [
    Player(),
    Transform({ x: 320, y: 180 }),
    Shape({ kind: 'circle', width: 32, height: 32, color: '#ffb020' }),
    Collider({ radius: 16 }),
  ])
  for (const [x, y, width, height] of [[160, 120, 30, 140], [480, 240, 30, 140], [320, 60, 180, 24], [320, 300, 180, 24]]) {
    createNode(engine, [
      Transform({ x, y }),
      Shape({ width, height, cornerRadius: 4, color: '#2b3445' }),
      Collider({ width, height }),
    ])
  }

  engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
}
