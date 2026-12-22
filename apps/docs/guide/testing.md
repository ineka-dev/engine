---
description: "Play a game from a test: hold keys, advance steps, read values, wait for a condition"
---

# Testing

`@ineka/test` plays your game from a test. It needs no browser, runs one minute of play in less than a second for a small game, and gives the same result each time.

<Example name="testing-coins" keys="Left and Right move. Take the three coins to open the door" touch="ArrowLeft ArrowRight" />

```bash
npm install -D @ineka/test vitest
```

This test plays the game above. It holds the right arrow until one coin is left, checks that the door is closed, then goes on:

```ts
import { createTestGame } from '@ineka/test'
import { expect, it } from 'vitest'
import { setup } from '../src/game'

it('opens the door after the last coin', async () => {
  using game = await createTestGame(setup)

  await game.until('count(Coin) == 1', { hold: ['keyboard:ArrowRight'] })
  expect(game.get('Door.isOpen')).toBe(false)

  await game.until('Door.isOpen', { hold: ['keyboard:ArrowRight'] })
  expect(game.count('Coin')).toBe(0)
})
```

Run it with `npx vitest`.

## Split the setup

A test has no screen and no sound. Put the rest of the game in a function that both the game and the tests call:

```ts
// src/game.ts
export async function setup(engine: Engine): Promise<void> {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(actionsPlugin([Gameplay]))
  engine.use(collisionPlugin())
  engine.use(physicsPlugin({ gravity: 0 }))
  await switchScene(engine, Level)
}
```

```ts
// src/main.ts
const engine = new Engine()
engine.use(pixiPlugin({ app }))
engine.run()
await setup(engine)
```

Your nodes keep their `Shape`, `Sprite` and `Text`. Without the renderer they are data that nobody draws.

If the game fetches its levels, tell where the files are. `fetch('/level-1.json')` then reads `public/level-1.json`:

```ts
using game = await createTestGame(setup, { files: 'public' })
```

## Play

| Call | |
| --- | --- |
| `await game.advance({ steps: 60 })` | Runs 60 fixed steps, one second of the game |
| `await game.advance({ until, steps })` | Stops when the condition is true, or after `steps`. `reached` tells which |
| `await game.until(condition)` | The same, and the test fails if the condition stays false for 600 steps |
| `await game.restart()` | Starts the current [scene](./scenes) again |
| `await game.run('win')` | Runs one of [your commands](./editor#your-own-commands) |

`advance` and `until` take these options:

| Option | |
| --- | --- |
| `hold: ['gameplay.move.right']` | What to hold all along: an [action](./input), or a control such as `keyboard:ArrowRight` |
| `press: ['gameplay.jump']` | What to press on the first step and release on the next one |
| `watch: ['Player.Transform.y']` | Values to follow |

`game.movePointer(x, y)` puts the mouse somewhere in the view.

### Write a condition

A condition is a function, or a short text:

- `Player.Transform.x > 100`
- `count(Brick) == 0`
- `scene == "level"`
- `!Player.isGrounded`

Join several with `&&`.

### Read what has happened

`advance` returns a report. One second to the right in the game above gives:

```ts
const report = await game.advance({
  steps: 60,
  hold: ['keyboard:ArrowRight'],
  watch: ['Player.Transform.x'],
})
// {
//   steps: 60,
//   destroyed: { Coin: 1 },
//   watched: {
//     'Player.Transform.x': {
//       from: 100, to: 300, min: 100, max: 300,
//       samples: [[5, 116.6667], [10, 133.3333], …],
//     },
//   },
// }
```

It also has `created`, `scene` when the scene has changed, and `errors`. `min` and `max` are good for a jump: compare its height with a number instead of looking at it.

## Read and write values

An address is a node, a trait, then a field:

```ts
game.get('Player.Transform.x')
game.set('Ball.Velocity.y', -300)
game.get('#12.Health.value')
game.count('Brick')
game.find('Player') // The number of the node, for the functions of the engine
```

| Address | Finds |
| --- | --- |
| `Player` | The nodes with this `Name`, or else the ones with this trait |
| `[Player]` | The nodes with this trait, whatever their name |
| `#12`, `Ball#12` | One node, by its number |
| `"Big boss"` | A name with spaces |

You can leave out the trait when it is the one that finds the node: `Door.isOpen` is `Door.Door.isOpen`. Booleans are `true` and `false` here, not the `0` and `1` of the arrays.

`set` saves a lot of time. Put the player where the test begins, and do not play up to that point:

```ts
it('stops at the edge of the screen', async () => {
  using game = await createTestGame(setup)
  game.set('Player.Transform.x', 600)
  await game.advance({ steps: 60, hold: ['keyboard:ArrowRight'] })
  expect(game.get('Player.Transform.x')).toBe(620)
})
```

A mistake in an address fails with a hint: `No node or trait is called Playr: did you mean Player?`

## Get the same result each time

- `Math.random` starts from a `seed`, which is `1`. Try other games with `createTestGame(setup, { seed: 2 })`.
- Game time moves by exact steps, whatever the speed of your computer. Timers of the browser do not follow it: use [`wait`](./tween#animate-something-else) and not `setTimeout`.
- A system that throws makes the test fail. In a real game, the engine logs the error and goes on. `throwErrors: false` gives you that behaviour.
- `using` destroys the game at the end of the test. If your tools do not know this keyword, call `game.destroy()`.

::: tip What to test first
Test the rules that you break without seeing it: the last coin opens the door, the player cannot leave the screen, the level can be won. Colors and the feel of a jump are for your eyes.
:::

`game.findProblems()` lists mistakes that make no noise, such as a `Velocity` in a game without the physics plugin. One test that expects an empty list is worth having.

## Drive a game in a page

`drive(engine)` gives the same methods for a game that already runs in a browser, for example from Playwright. The first step takes the game off the clock, and `release()` gives it back.

Coding agents play your game with the same steps and the same addresses: see [AI agents](./agents).
