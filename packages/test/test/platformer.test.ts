import type { Engine } from '@ineka/engine'
import { actionsPlugin, defineActions, getActionVector, isActionDown, isActionPressed } from '@ineka/actions'
import { Collider, collisionPlugin, forEachContactStarted, moveAndSlide } from '@ineka/collision'
import { addChild, createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { keyboardPlugin } from '@ineka/keyboard'
import { expect, it } from 'vitest'
import { createTestGame } from '../src'

// The code of the guide `platformer.md`: keep them the same.
const Player = defineTrait({ speedY: 0, isGrounded: false }, { name: 'Player' })
const OneWay = defineTrait({}, { name: 'OneWay' })
const Enemy = defineTrait({}, { name: 'Enemy' })
const Gameplay = defineActions('gameplay', { jump: ['keyboard:Space'], move: { left: ['keyboard:ArrowLeft'], right: ['keyboard:ArrowRight'] } })

const RUN = 220
const GRAVITY = 1600
const JUMP = 620
const JUMP_CUT = 200
const MAX_FALL = 900

const playerSystem = defineSystem([Player], (engine, delta, id, player) => {
  const { speedY, isGrounded } = player.data
  if (isGrounded[id] && isActionPressed(engine, Gameplay.jump))
    speedY[id] = -JUMP
  else if (speedY[id] < -JUMP_CUT && !isActionDown(engine, Gameplay.jump))
    speedY[id] = -JUMP_CUT
  speedY[id] = Math.min(MAX_FALL, speedY[id] + GRAVITY * delta)

  const speedX = getActionVector(engine, Gameplay.move).x * RUN
  const move = moveAndSlide(engine, id, speedX * delta, speedY[id] * delta)
  isGrounded[id] = move.onFloor ? 1 : 0
  if (move.onFloor || move.onCeiling)
    speedY[id] = 0
})

function oneWaySystem(engine: Engine): void {
  const players = engine.query(Transform, Collider, Player)
  if (players.activeNodeCount === 0)
    return
  const player = players.activeNodes[0]
  const { data: transform } = engine.get(Transform)
  const { data: collider } = engine.get(Collider)
  const feet = transform.y[player] + collider.height[player] / 2

  const platforms = engine.query(Transform, Collider, OneWay)
  for (let i = 0; i < platforms.activeNodeCount; i++) {
    const id = platforms.activeNodes[i]
    collider.isSensor[id] = feet <= transform.y[id] - collider.height[id] / 2 + 0.5 ? 0 : 1
  }
}

function setup(engine: Engine): void {
  engine.use(keyboardPlugin()).use(actionsPlugin([Gameplay])).use(collisionPlugin())
  engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
  engine.addSystem('fixed-step', oneWaySystem, { name: 'one-way', before: 'player' })
  engine.addSystem('fixed-step', () => {
    forEachContactStarted(engine, Player, Enemy, (player, enemy) => {
      const { y } = engine.get(Transform).data
      const { speedY } = engine.get(Player).data
      const isAbove = y[player] < y[enemy] - engine.get(Collider).data.height[enemy] / 2
      if (speedY[player] > 0 && isAbove) {
        destroyNode(engine, enemy)
        speedY[player] = -350
      }
      else {
        destroyNode(engine, player)
      }
    })
  }, { name: 'rules', after: 'collision' })

  const add = (x: number, y: number, width: number, height: number, ...traits: Parameters<typeof createNode>[1] & object): void => {
    addChild(engine, engine.rootNode, createNode(engine, [Transform({ x, y }), Collider({ width, height }), ...traits]))
  }
  add(400, 520, 800, 40)
  add(100, 405, 120, 10, OneWay())
  add(100, 480, 24, 32, Player())
  addChild(engine, engine.rootNode, createNode(engine, [Transform({ x: 400, y: 486 }), Collider({ width: 28, height: 28, isSensor: true }), Enemy()]))
}

it('jumps on the platform from below', async () => {
  using game = await createTestGame(setup)
  await game.until('Player.Player.isGrounded')
  await game.advance({ steps: 60, hold: ['gameplay.jump'] })
  expect(game.get('Player.Transform.y')).toBeCloseTo(384, 0)
})

it('jumps as high as the guide says, and less with a short press', async () => {
  using game = await createTestGame(setup)
  game.set('Player.Transform.x', 250)
  await game.until('Player.Player.isGrounded')
  const jump = async (options: object): Promise<number> => {
    const { watched } = await game.advance({ steps: 60, watch: ['Player.Transform.y'], ...options })
    const { min, max } = watched!['Player.Transform.y'] as { min: number, max: number }
    return max - min
  }
  const high = await jump({ hold: ['gameplay.jump'] })
  expect(high).toBeGreaterThan(110)
  expect(high).toBeLessThan(121)
  expect(await jump({ press: ['gameplay.jump'] })).toBeLessThan(high / 2)
})

it('defeats an enemy from above, and not from the side', async () => {
  using above = await createTestGame(setup)
  above.set('Player.Transform.x', 400).set('Player.Transform.y', 400)
  await above.until('count(Enemy) == 0')
  expect(above.count('Player')).toBe(1)

  using side = await createTestGame(setup)
  await side.until('count(Player) == 0', { hold: ['gameplay.move.right'] })
  expect(side.count('Enemy')).toBe(1)
})
