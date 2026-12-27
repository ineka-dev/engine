import type { Engine } from '@ineka/engine'
import { Collider, collisionPlugin, forEachContactStarted, moveAndSlide } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

// #region player
const RUN = 220
const GRAVITY = 1600
const JUMP = 560
/** A short press gives a small jump. */
const JUMP_CUT = 180
const MAX_FALL = 800
/** How long the player can still jump after they leave the ground, in seconds. */
const COYOTE = 0.1
/** How long the game remembers a jump that was pressed too early. */
const BUFFER = 0.1

const Player = defineTrait({ speedY: 0, groundTimer: 0, jumpTimer: 0 }, { name: 'Player' })

const playerSystem = defineSystem([Player], (engine, delta, id, player) => {
  const { speedY, groundTimer, jumpTimer } = player.data
  groundTimer[id] -= delta
  jumpTimer[id] = isKeyPressed(engine, 'SPACE') ? BUFFER : jumpTimer[id] - delta

  if (jumpTimer[id] > 0 && groundTimer[id] > 0) {
    speedY[id] = -JUMP
    jumpTimer[id] = groundTimer[id] = 0
  }
  else if (speedY[id] < -JUMP_CUT && !isKeyDown(engine, 'SPACE')) {
    speedY[id] = -JUMP_CUT
  }
  speedY[id] = Math.min(MAX_FALL, speedY[id] + GRAVITY * delta)

  const direction = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
  const move = moveAndSlide(engine, id, direction * RUN * delta, speedY[id] * delta)
  if (move.onFloor)
    groundTimer[id] = COYOTE
  if (move.onFloor || move.onCeiling)
    speedY[id] = 0
})
// #endregion player

// #region one-way
/** Solid for a player whose feet are above it. */
const OneWay = defineTrait({}, { name: 'OneWay' })

function oneWaySystem(engine: Engine): void {
  const player = engine.query(Player).activeNodes[0]
  const { y } = engine.get(Transform).data
  const { height, isSensor } = engine.get(Collider).data
  const feet = y[player] + height[player] / 2

  const platforms = engine.query(OneWay)
  for (let i = 0; i < platforms.activeNodeCount; i++) {
    const id = platforms.activeNodes[i]
    isSensor[id] = feet <= y[id] - height[id] / 2 + 0.5 ? 0 : 1
  }
}
// #endregion one-way

// #region enemy
const Enemy = defineTrait({ speed: 60 }, { name: 'Enemy' })

const enemySystem = defineSystem([Enemy, Transform], (engine, delta, id, enemy, transform) => {
  const { x } = transform.data
  x[id] += enemy.data.speed[id] * delta
  if (x[id] < 260 || x[id] > 600)
    enemy.data.speed[id] *= -1
})

function stompSystem(engine: Engine): void {
  const { x, y } = engine.get(Transform).data
  const { speedY } = engine.get(Player).data
  forEachContactStarted(engine, Player, Enemy, (player, enemy) => {
    if (speedY[player] > 0 && y[player] < y[enemy] - 8) {
      destroyNode(engine, enemy)
      speedY[player] = -380
    }
    else {
      x[player] = 60
      y[player] = 200
      engine.snap(player)
    }
  })
}
// #endregion enemy

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin())

  createNode(engine, [
    Player(),
    Transform({ x: 60, y: 200 }),
    Shape({ width: 24, height: 34, cornerRadius: 6, color: '#2b90ff' }),
    Collider({ width: 24, height: 34 }),
  ])

  // The ground, and a wall at each side of the view.
  for (const [x, y, width, height] of [[320, 340, 640, 40], [-10, 180, 20, 360], [650, 180, 20, 360]])
    createNode(engine, [Transform({ x, y }), Shape({ width, height, color: '#7d808640' }), Collider({ width, height })])

  for (const [x, y] of [[180, 250], [330, 180], [500, 230], [480, 110]]) {
    createNode(engine, [
      OneWay(),
      Transform({ x, y }),
      Shape({ width: 110, height: 12, cornerRadius: 6, color: '#7d808640' }),
      Collider({ width: 110, height: 12 }),
    ])
  }

  for (const x of [320, 540]) {
    createNode(engine, [
      Enemy(),
      Transform({ x, y: 307 }),
      Shape({ width: 28, height: 26, cornerRadius: 8, color: '#e9525c' }),
      // A sensor: the player goes through it, and the rule above decides who wins.
      Collider({ width: 28, height: 26, isSensor: true }),
    ])
  }

  engine.addSystem('fixed-step', oneWaySystem, { name: 'one-way', before: 'player' })
  engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
  engine.addSystem('fixed-step', enemySystem, { name: 'enemies', before: 'collision' })
  engine.addSystem('fixed-step', stompSystem, { name: 'stomp', after: 'collision' })
}
