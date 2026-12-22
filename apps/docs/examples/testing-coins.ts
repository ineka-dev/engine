import type { Engine } from '@ineka/engine'
import { Collider, collisionPlugin, forEachContactStarted } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, destroyNode, Name, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

const Player = defineTrait({ speed: 200 }, { name: 'Player' })
const Coin = defineTrait({}, { name: 'Coin' })
const Door = defineTrait({ isOpen: false }, { name: 'Door' })

const playerSystem = defineSystem([Transform, Player], (engine, delta, id, transform, player) => {
  const direction = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
  const x = transform.data.x[id] + direction * player.data.speed[id] * delta
  transform.data.x[id] = Math.max(20, Math.min(620, x))
})

function collectSystem(engine: Engine): void {
  forEachContactStarted(engine, Player, Coin, (player, coin) => destroyNode(engine, coin))
}

const doorSystem = defineSystem([Door, Shape], (engine, delta, id, door, shape) => {
  if (engine.query(Coin).activeNodeCount > 0)
    return
  door.data.isOpen[id] = 1
  shape.data.color[id] = '#4ade80'
})

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true })).use(collisionPlugin())

  createNode(engine, [
    Transform({ x: 320, y: 320 }),
    Shape({ width: 640, height: 80, color: '#2b3445' }),
  ])
  createNode(engine, [
    Door(),
    Transform({ x: 590, y: 235 }),
    Shape({ width: 50, height: 90, color: '#f87171' }),
  ])
  for (const x of [220, 330, 440]) {
    createNode(engine, [
      Name({ value: 'Coin' }),
      Coin(),
      Transform({ x, y: 260 }),
      Shape({ kind: 'circle', width: 20, height: 20, color: '#ffb020' }),
      Collider({ radius: 10, isSensor: true }),
    ])
  }
  createNode(engine, [
    Player(),
    Transform({ x: 100, y: 260 }),
    Shape({ width: 32, height: 40, cornerRadius: 6, color: '#4a90ff' }),
    Collider({ width: 32, height: 40 }),
  ])

  engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
  engine.addSystem('fixed-step', collectSystem, { name: 'collect', after: 'collision' })
  engine.addSystem('fixed-step', doorSystem, { name: 'door', after: 'collect' })
}
