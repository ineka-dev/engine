---
description: Run, jump with coyote time, one-way platforms, enemies to stomp
---

# Platformer player

A player that runs, jumps on platforms from below, and lands on enemies.

<Example name="platformer" region="player" keys="Arrows run, Space jumps. Hold it to jump higher" touch="ArrowLeft ArrowRight Space" />

The player moves with [`moveAndSlide`](./collision) and has no `Body`. The physics would make it slide, bounce and turn over, and a platformer character should stop the moment you release the key.

Add the system before the collisions:

```ts
engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
```

## Make the jump feel right

Four details separate a stiff jump from a good one, and the code above has them all:

- **A short press gives a small jump.** When you release Space on the way up, the speed drops to `JUMP_CUT`.
- **You can jump a little too late.** For 0.1 s after you walk off a ledge, you can still jump. Players believe that they pressed in time, and blame the game. Developers call this coyote time.
- **You can jump a little too early.** If you press Space before you land, the game remembers it for 0.1 s.
- **The fall has a maximum speed.** You can still steer after a long drop.

Set `COYOTE` and `BUFFER` to 0 and play again to feel the difference.

The jump rises by `JUMP² / (2 × GRAVITY)`: 98 pixels here. Place your platforms a bit lower than that. The tallest step in this level is 76 pixels.

## Jump through platforms

The blue platforms let you pass from below and hold you from above. A platform is a sensor, which stops nothing, until the feet of the player are over it:

<Example name="platformer" region="one-way" game="false" />

Run this system before `player`. To let the player drop down through a platform, skip the test while they hold the down key.

## Land on an enemy

A contact tells you that two nodes touch. To know who wins, compare their positions and check that the player falls:

```ts
const { y } = engine.get(Transform).data
const { speedY } = engine.get(Player).data

forEachContactStarted(engine, Player, Enemy, (player, enemy) => {
  if (speedY[player] > 0 && y[player] < y[enemy] - 8) {
    destroyNode(engine, enemy)
    speedY[player] = -380 // Bounce
  }
  else {
    void restartScene(engine) // In a scene. The game above moves the player back.
  }
})
```

::: warning Make the enemy a sensor
Give it `Collider({ isSensor: true })`. If the enemy is solid, the player lands on it as on the floor, and `speedY` is already 0 when your rule reads it.
:::

## Test the jump

You will change these numbers often. A [test](./testing) tells you when a level becomes impossible:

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

- Draw a character that runs with [`SpriteAnimation`](./rendering).
- Add a [camera](./camera) with a dead zone, so that small jumps don't move the view.
- Put each level in a [scene](./scenes).
