import type { Engine, NodeId } from '@ineka/engine'
import { Collider, collisionPlugin, forEachContactStarted, moveAndSlide } from '@ineka/collision'
import { addChild, createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Display, Sprite, SpriteAnimation, Text } from '@ineka/pixi'
import { easeOutBack, easeOutCubic, tween } from '@ineka/tween'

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

// #region look
/** The picture is a child of the player: it can stretch without changing the collider. */
const Look = defineTrait({ wasInAir: false }, { name: 'Look' })

const lookSystem = defineSystem([Look, Sprite, SpriteAnimation], (engine, delta, id, look, sprite, { data }) => {
  const isInAir = engine.get(Player).data.groundTimer[engine.graph.parent[id]] < COYOTE
  const direction = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
  data.animation[id] = isInAir ? 'ino-jump' : direction ? 'ino-run' : 'ino-idle'
  data.fps[id] = direction ? 14 : 6
  if (direction)
    sprite.data.flipX[id] = Number(direction < 0)

  if (Number(isInAir) !== look.data.wasInAir[id])
    squash(engine, id, isInAir ? 0.75 : 1.3)
  look.data.wasInAir[id] = Number(isInAir)
})

/** Wide and flat on the ground, thin and tall in the air, then back to normal. */
function squash(engine: Engine, node: NodeId, width: number): void {
  const { scaleX, scaleY } = engine.get(Transform).data
  scaleX[node] = width
  scaleY[node] = 1 / width
  tween(engine, node, Transform, { scaleX: 1, scaleY: 1 }, { duration: 0.25, ease: easeOutBack })
}
// #endregion look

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
  if (x[id] < 250 || x[id] > 610)
    enemy.data.speed[id] *= -1
})

function stompSystem(engine: Engine): void {
  const { x, y } = engine.get(Transform).data
  const { speedY } = engine.get(Player).data
  forEachContactStarted(engine, Player, Enemy, (player, enemy) => {
    if (speedY[player] > 0 && y[player] < y[enemy] - 8) {
      leaveFlat(engine, x[enemy], y[enemy])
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

function leaveFlat(engine: Engine, x: number, y: number): void {
  const flat = createNode(engine, [Transform({ x, y }), Sprite({ texture: 'gloop-flat-0' }), Display()])
  tween(engine, flat, Display, { alpha: 0 }, { duration: 0.4, delay: 0.4, onComplete: () => destroyNode(engine, flat) })
}

// #region coins
const Coin = defineTrait({}, { name: 'Coin' })

function coinSystem(engine: Engine): void {
  forEachContactStarted(engine, Player, Coin, (_, coin) => {
    const { x, y } = engine.get(Transform).data
    const plus = createNode(engine, [Transform({ x: x[coin], y: y[coin] }), Text({ text: '+1', size: 20, color: '#2a2352' }), Display()])
    tween(engine, plus, Transform, { y: y[coin] - 34 }, { duration: 0.5, ease: easeOutCubic })
    tween(engine, plus, Display, { alpha: 0 }, { duration: 0.5, onComplete: () => destroyNode(engine, plus) })
    destroyNode(engine, coin)
  })
}
// #endregion coins

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin())

  createNode(engine, [Transform({ x: 320, y: 180 }), Sprite({ texture: 'day' }), Display({ z: -2 })])
  for (const [x, y, texture] of [[95, 272, 'tree'], [250, 300, 'flower'], [272, 300, 'flower-blue'], [590, 272, 'tree']] as const)
    createNode(engine, [Transform({ x, y }), Sprite({ texture }), Display({ z: -1 })])

  const player = createNode(engine, [
    Player(),
    Transform({ x: 60, y: 200 }),
    Collider({ width: 24, height: 38 }),
    Display({ z: 1 }),
  ])
  const look = createNode(engine, [
    Look(),
    Transform({ y: 19 }),
    Sprite({ anchorY: 1 }), // The feet are at the position of the node.
    SpriteAnimation({ sheet: 'cast', animation: 'ino-idle' }),
  ])
  addChild(engine, engine.rootNode, player)
  addChild(engine, player, look)

  createNode(engine, [Transform({ x: 320, y: 340 }), Sprite({ texture: 'ground' }), Collider({ width: 640, height: 40 })])
  // A wall at each side of the view.
  for (const x of [-10, 650])
    createNode(engine, [Transform({ x, y: 0 }), Collider({ width: 20, height: 1000 })])

  for (const [x, y] of [[180, 250], [330, 180], [500, 230], [480, 110]]) {
    createNode(engine, [
      OneWay(),
      Transform({ x, y }),
      Sprite({ texture: 'platform' }),
      Collider({ width: 116, height: 18 }),
    ])
    for (const side of [-30, 0, 30]) {
      createNode(engine, [
        Coin(),
        Transform({ x: x + side, y: y - 32 }),
        SpriteAnimation({ sheet: 'cast', animation: 'coin-spin', fps: 10 }),
        Collider({ radius: 10, isSensor: true }),
      ])
    }
  }

  for (const x of [320, 540]) {
    createNode(engine, [
      Enemy(),
      Transform({ x, y: 306 }),
      SpriteAnimation({ sheet: 'cast', animation: 'gloop-walk', fps: 8 }),
      // A sensor: the player goes through it, and the rule above decides who wins.
      Collider({ width: 32, height: 24, isSensor: true }),
    ])
  }

  engine.addSystem('fixed-step', oneWaySystem, { name: 'one-way', before: 'player' })
  engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
  engine.addSystem('fixed-step', enemySystem, { name: 'enemies', before: 'collision' })
  engine.addSystem('fixed-step', stompSystem, { name: 'stomp', after: 'collision' })
  engine.addSystem('fixed-step', coinSystem, { name: 'coins', after: 'collision' })
  engine.addSystem('step', lookSystem, { name: 'look' })
}
