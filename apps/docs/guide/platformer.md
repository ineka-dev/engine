---
description: Run and jump with coyote time and a jump buffer, one-way platforms, enemies to stomp
---

# Platformer player

A player who runs, jumps through platforms and lands on enemies. Take the parts that your game needs.

<Example name="platformer" region="player" keys="Arrows run, Space jumps. Hold it to jump higher" try="set JUMP to 900" touch="ArrowLeft ArrowRight Space" />

The player moves with [`moveAndSlide`](./collision#move-a-character) and has no `Body`, so it stops when you release the key. Add the system before the collisions:

```ts
engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
```

## Make the jump feel right

Four rules make this jump easier to control:

- **A short press gives a small jump.** When you release Space on the way up, the speed drops to `JUMP_CUT`.
- **You can jump a little too late.** You have 0.1 s after you walk off a ledge. This is coyote time.
- **You can jump a little too early.** The game remembers Space for 0.1 s before you land.
- **The fall has a maximum speed.** You can still steer after a long drop.

Set `COYOTE` and `BUFFER` to 0 and play again to feel the difference.

::: details Choose a jump by its height and its time
Start from a height in pixels and a time to the top in seconds:

```ts
const HEIGHT = 98
const TIME_TO_TOP = 0.35
const GRAVITY = 2 * HEIGHT / TIME_TO_TOP ** 2 // 1600
const JUMP = 2 * HEIGHT / TIME_TO_TOP // 560
```

The player reaches 93.3 pixels, because the system changes the speed before it moves. The jump loses `JUMP * delta / 2`. In `fixed-step`, the height is the same on any screen.

For a faster landing, multiply `GRAVITY` by 1.5 while `speedY` is positive.
:::

## Jump through platforms

A one-way platform is a sensor, which stops nothing, until the feet of the player are above it:

<Example name="platformer" region="one-way" game="false" />

Run this system before `player`. To let the player drop through a platform, make it a sensor while they hold the down key.

::: details One-way platforms for two players
`isSensor` has one value for everybody. With two players, give each one a layer, and open or close its bit in the `mask` of the platform:

```ts
const { layer, mask, height } = engine.get(Collider).data

for (const player of [player1, player2]) {
  const isAbove = y[player] + height[player] / 2 <= y[platform] - height[platform] / 2 + 0.5
  if (isAbove)
    mask[platform] |= layer[player]
  else
    mask[platform] &= ~layer[player]
}
```

Keep the half pixel: `moveAndSlide` leaves a character 0.05 pixels inside the floor.
:::

## Land on an enemy

Compare the positions, and check that the player falls:

<Example name="platformer" region="enemy" game="false" />

Run `stompSystem` after `collision`. In a game with [scenes](./scenes), call `restartScene(engine)` in place of moving the player back.

::: warning If the bounce does not happen
Give the enemy `Collider({ isSensor: true })`. The player lands on a solid enemy as on the floor, and `speedY` is already 0 when your rule reads it.
:::

## Test the jump

A [test](./testing) tells you when a platform gets out of reach:

```ts
it('reaches the first platform', async () => {
  using game = await createTestGame(setup)
  game.set('Player.Transform.x', 180)
  await game.advance({ steps: 60 })
  await game.advance({ steps: 60, hold: ['keyboard:Space'] })
  expect(game.get('Player.Transform.y')).toBeCloseTo(227, 0)
})
```

Next, add a [camera](./camera) that ignores small jumps, or give the player [health](./health).
