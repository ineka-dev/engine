import type { Engine, NodeId } from '@ineka/engine'
import {
  Collider,
  collisionPlugin,
  forEachContactStarted,
  isTouching,
  moveAndSlide,
} from '@ineka/collision'
import { addTrait, createNode, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

const Player = defineTrait({ speed: 260 }, { name: 'Player' })
const Coin = defineTrait({}, { name: 'Coin' })
const Mud = defineTrait({}, { name: 'Mud' })

const WALLS = [
  { x: 320, y: 5, width: 640, height: 10 },
  { x: 320, y: 355, width: 640, height: 10 },
  { x: 5, y: 180, width: 10, height: 360 },
  { x: 635, y: 180, width: 10, height: 360 },
  { x: 180, y: 120, width: 20, height: 220 },
  { x: 460, y: 240, width: 20, height: 220 },
]

interface Box { x: number, y: number, width: number, height: number }

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true })).use(collisionPlugin())

  function createBox({ x, y, width, height }: Box, color: string, isSensor = false): NodeId {
    return createNode(engine, [
      Transform({ x, y }),
      Shape({ width, height, color }),
      Collider({ width, height, isSensor }),
    ])
  }

  addTrait(engine, createBox({ x: 320, y: 180, width: 160, height: 120 }, '#d9dce1', true), Mud)
  WALLS.forEach(wall => createBox(wall, '#2b2f36'))
  for (const x of [60, 250, 390, 550]) {
    for (const y of [60, 300])
      addTrait(engine, createBox({ x, y, width: 16, height: 16 }, '#f5a524', true), Coin)
  }
  const player = createBox({ x: 110, y: 180, width: 28, height: 28 }, '#2b7fff')
  addTrait(engine, player, Player)

  // #region player
  engine.addSystem('fixed-step', (engine, delta) => {
    const slow = isTouching(engine, player, Mud) ? 0.3 : 1
    const speed = engine.get(Player).data.speed[player] * slow
    const x = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
    const y = Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP'))
    moveAndSlide(engine, player, x * speed * delta, y * speed * delta)
  }, { name: 'player', before: 'collision' })

  engine.addSystem('fixed-step', () => {
    forEachContactStarted(engine, player, Coin, (_, coin) => {
      destroyNode(engine, coin)
    })
  }, { name: 'coins', after: 'collision' })
  // #endregion player
}
