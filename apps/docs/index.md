---
layout: home
titleTemplate: A small 2D game engine for TypeScript
---

<div class="side"><div>

## Say what a thing has

You build a coin, a wall or a boss from the same small parts. Add `Body` to a coin and it falls. Remove its `Collider` and it falls through the floor.

[Nodes, traits and systems](./guide/concepts)

</div>

```ts
const coin = createNode(engine, [
  Transform({ x: 320, y: 40 }),
  Sprite({ texture: 'coin' }),
  Collider({ radius: 8 }),
  Coin({ value: 10 }),
])

addTrait(engine, coin, Body, { bounce: 0.6 })
```

</div>

<div class="side"><div>

## Write the rule once

A rule talks about all the players and all the coins. You keep the rules of your game in one place, and read them in the order they run.

[Your first game](./guide/tutorial)

</div>

```ts
engine.addSystem('fixed-step', () => {
  forEachContactStarted(engine, Player, Coin, (player, coin) => {
    score += engine.get(Coin).data.value[coin]
    playSound(engine, 'coin')
    destroyNode(engine, coin)
  })
}, { name: 'collect', after: 'collision' })
```

</div>

<div class="side"><div>

## Let a test play the game

`@ineka/test` plays your game without a browser: it holds keys, waits for something to happen and reads the values. One second of game takes a few milliseconds.

[Testing](./guide/testing)

</div>

```ts
it('collects the coin on the first platform', async () => {
  using game = await createTestGame(setup)

  await game.advance({ steps: 60, hold: ['gameplay.move.right'] })
  await game.until('count(Coin) == 0')

  expect(game.get('Player.Player.isGrounded')).toBe(true)
})
```

</div>
