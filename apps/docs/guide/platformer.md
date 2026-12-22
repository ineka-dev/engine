# Recipe: Platformer Player

A player that runs, jumps and stands on platforms. It moves with [`moveAndSlide`](./collision) and not with a `Body`: a character has to stop, turn and jump at once, and the physics would make it slide and bounce.

```ts
// src/traits.ts
import { defineTrait } from '@ineka/engine'

export const Player = defineTrait({ speedY: 0, isGrounded: false }, { name: 'Player' })
/** Solid only for a player whose feet are above it. */
export const OneWay = defineTrait({}, { name: 'OneWay' })
```

```ts
// src/systems/player.ts
import { getActionVector, isActionDown, isActionPressed } from '@ineka/actions'
import { moveAndSlide } from '@ineka/collision'
import { defineSystem } from '@ineka/engine'
import { Gameplay } from '../actions'
import { Player } from '../traits'

const RUN = 220
const GRAVITY = 1600
const JUMP = 620
/** A short press gives a small jump. */
const JUMP_CUT = 200
const MAX_FALL = 900

export const playerSystem = defineSystem([Player], (engine, delta, id, player) => {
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
```

```ts
engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
```

The player has a `Transform`, a `Collider` and the `Player` trait. The ground and the walls have a `Transform` and a `Collider`.

The jump rises by `JUMP² / (2 × GRAVITY)`: 120 pixels here. Leave some room when you place the platforms.

---

## One-Way Platforms

The player jumps through them from below, and lands on them. A platform is a sensor until the feet of the player are above it:

```ts
import type { Engine } from '@ineka/engine'
import { Collider } from '@ineka/collision'
import { Transform } from '@ineka/engine'

export function oneWaySystem(engine: Engine): void {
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

engine.addSystem('fixed-step', oneWaySystem, { name: 'one-way', before: 'player' })
```

---

## Jump on an Enemy

The contact does not say where the player came from: compare the positions, and check that the player falls.

```ts
forEachContactStarted(engine, Player, Enemy, (player, enemy) => {
  const { y } = engine.get(Transform).data
  const { speedY } = engine.get(Player).data
  const isAbove = y[player] < y[enemy] - engine.get(Collider).data.height[enemy] / 2
  if (speedY[player] > 0 && isAbove) {
    destroyNode(engine, enemy)
    speedY[player] = -350
  }
  else {
    void restartScene(engine)
  }
})
```

The enemy is a sensor (`Collider({ isSensor: true })`), or the player would land on it as on the ground, with a `speedY` of 0.

---

## Check It

```ts
it('jumps on the platform from below', async () => {
  using game = await createTestGame(setup)
  await game.until('Player.Player.isGrounded')
  await game.advance({ steps: 60, hold: ['gameplay.jump'] })
  expect(game.get('Player.Transform.y')).toBeCloseTo(384, 0)
})
```

See [Testing](./testing).
