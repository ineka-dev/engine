---
description: Run and jump with coyote time and a jump buffer, one-way platforms, enemies to stomp
---

# Platformer player

A player who runs, jumps through platforms and lands on enemies. Each part works alone, so take the ones that your game needs.

<Example name="platformer" region="player" keys="Arrows run, Space jumps. Hold it to jump higher" try="set JUMP to 900" touch="ArrowLeft ArrowRight Space" />

The player moves with [`moveAndSlide`](./collision) and has no `Body`. With physics, it would slide, bounce and turn over. Here, it stops when you release the key.

Add the system before the collisions:

```ts
engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
```

## Make the jump feel right

The code above has four rules that make a jump easier to control:

- **A short press gives a small jump.** When you release Space on the way up, the speed drops to `JUMP_CUT`.
- **You can jump a little too late.** You can still jump for 0.1 s after you walk off a ledge. This is called coyote time.
- **You can jump a little too early.** If you press Space before you land, the game remembers it for 0.1 s.
- **The fall has a maximum speed.** You can still steer after a long drop.

Set `COYOTE` and `BUFFER` to 0 and play again to feel the difference.

With these numbers, the player jumps 93 pixels high. The highest step in this level is 76 pixels. Keep some room like this in your levels.

::: details Choose a jump by its height and its time
`GRAVITY` and `JUMP` are hard to guess. Start from a height in pixels and a time to the top in seconds, and compute both:

```ts
const HEIGHT = 98
const TIME_TO_TOP = 0.35
const GRAVITY = 2 * HEIGHT / TIME_TO_TOP ** 2 // 1600
const JUMP = 2 * HEIGHT / TIME_TO_TOP // 560
```

The player reaches 93.3 pixels instead of 98. The system changes the speed first and then moves (semi-implicit Euler), so the jump loses `JUMP * delta / 2`, here 4.7 pixels. `delta` is always 1/60 s in `fixed-step`, so the height is the same on every screen. In a `step` system, it would change with the frame rate.

For a faster landing, multiply `GRAVITY` by 1.5 while `speedY` is positive. The height stays the same.
:::

## Jump through platforms

A one-way platform lets the player pass from below and holds them from above. It is a sensor, which stops nothing, until the feet of the player are above it:

<Example name="platformer" region="one-way" game="false" />

Run this system before `player`. To let the player drop through a platform, make it a sensor while they hold the down key.

::: details One-way platforms for two players
`isSensor` has one value for everybody. With two players, a platform would be solid for both as soon as one of them stands on it.

Use layers instead. Two nodes touch only if each one accepts the layer of the other, as [`canTouch`](https://github.com/ineka-dev/engine/blob/main/packages/collision/src/CollisionWorld.ts) shows. Give each player a layer, keep the platforms solid, and open or close the bit of each player in the `mask` of the platform:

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

Keep the half pixel. `moveAndSlide` leaves a character 0.05 pixels inside the floor, so that the contact lasts.
:::

## Land on an enemy

A contact tells you that two nodes touch. To know who wins, compare their positions and check that the player falls:

<Example name="platformer" region="enemy" game="false" />

Run `stompSystem` after `collision`, so that it reads the contacts of the same step. In a game with [scenes](./scenes), call `restartScene(engine)` instead of moving the player back.

::: warning If the bounce never happens
Give the enemy `Collider({ isSensor: true })`. The player lands on a solid enemy as on the floor, and `speedY` is already 0 when your rule reads it.
:::

## Test the jump

You will change these numbers often. A [test](./testing) tells you when a platform gets out of reach:

```ts
it('reaches the first platform', async () => {
  using game = await createTestGame(setup)
  game.set('Player.Transform.x', 180)
  await game.advance({ steps: 60 })
  await game.advance({ steps: 60, hold: ['keyboard:Space'] })
  expect(game.get('Player.Transform.y')).toBeCloseTo(227, 0)
})
```

## Go further

- Add a [camera](./camera) that ignores small jumps.
- Give the player [health](./health).
- Put each level in a [scene](./scenes).
