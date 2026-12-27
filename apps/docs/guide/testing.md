---
description: "Play a game from a test: hold keys, advance steps, read values, wait for a condition"
---

# Testing

`@ineka/test` plays your game without a browser. One minute of a small game takes less than a second, with the same result each time.

<Example name="collision" region="player" keys="Arrows move the square" try="set 0.3 to 1, and the mud no longer slows you down" touch="ArrowLeft ArrowRight ArrowUp ArrowDown" />

```bash
npm install -D @ineka/test vitest
```

This test plays the game above. It holds the up arrow, then the left one until a coin is gone:

```ts
import { createTestGame } from '@ineka/test'
import { expect, it } from 'vitest'
import { setup } from '../src/game'

it('takes the coin in the corner', async () => {
  using game = await createTestGame(setup)
  expect(game.count('Coin')).toBe(8)

  await game.until('Player.Transform.y < 70', { hold: ['keyboard:ArrowUp'] })
  await game.until('count(Coin) == 7', { hold: ['keyboard:ArrowLeft'] })
})
```

Run it with `npx vitest`.

::: tip Does TypeScript not find `Disposable`?
`using` cleans up the game at the end of the test. In `tsconfig.json`, add `"ESNext.Disposable"` to `lib`, and the folder of your tests to `include`.
:::

## Split the setup

A test has no screen and no sound. Put the rest of the game in a function that both the game and the tests call:

```ts
// src/game.ts
export async function setup(engine: Engine): Promise<void> {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin())
  engine.use(physicsPlugin({ gravity: 0 }))
  await switchScene(engine, Level)
}
```

```ts
// src/main.ts
const engine = new Engine()
engine.use(pixiPlugin({ app }))
await setup(engine)
engine.run()
```

If the game fetches its levels, tell where the files are. `fetch('/level-1.json')` then reads `public/level-1.json`:

```ts
using game = await createTestGame(setup, { files: 'public' })
```

::: details What is different from the real game?
- **No renderer**, so no `engine.context.view`. Give your colliders their size in numbers, and not from a picture.
- **No clock.** Each step is a frame of exactly 1/60 s, so `fixed-step` and `step` both run once.
- **No player.** `hold` and `press` write to the input devices, as the events of the browser do.

Between two steps, `advance` lets promises go on and waits for a scene that loads. `game.step(3600)` does not, and is faster.
:::

## Play

| Call | |
| --- | --- |
| `await game.advance({ steps: 60 })` | Runs 60 fixed steps, one second of the game |
| `await game.advance({ until, steps })` | Stops when the condition is true, or after `steps`. `reached` tells which |
| `await game.until(condition)` | The same, and the test fails if the condition stays false for 600 steps |
| `await game.restart()` | Starts the current [scene](./scenes) again |
| `await game.run('win')` | Runs one of [your commands](./editor#your-own-commands) |

| Option of `advance` and `until` | |
| --- | --- |
| `hold: ['gameplay.move.right']` | What to hold all along: an [action](./input#actions), or a control such as `keyboard:ArrowRight` |
| `press: ['gameplay.jump']` | What to press on the first step and release on the next one |
| `watch: ['Player.Transform.y']` | Values to follow |

`game.movePointer(x, y)` puts the mouse somewhere in the view.

### Write a condition

A condition is a short text:

- `Player.Transform.x > 100`
- `count(Brick) == 0 && scene == "level"`
- `!Player.isGrounded`

A typing mistake fails with a hint: `did you mean Brick?`. For `||` or arithmetic, give a function:

```ts
const { x } = game.engine.get(Transform).data
const player = game.find('Player')
await game.until(() => x[player] > 500 || x[player] < 100)
```

A node that dies has no value, so `Boss.Health.value < 10` turns false when the boss disappears. Wait for `count(Boss) == 0`.

### Read what has happened

`advance` returns a report. In the game above, one second to the left ends at the wall:

```ts
const report = await game.advance({
  steps: 60,
  hold: ['keyboard:ArrowLeft'],
  watch: ['Player.Transform.x'],
})
// {
//   steps: 60,
//   watched: {
//     'Player.Transform.x': {
//       from: 110, to: 23.95, min: 23.95, max: 110,
//       samples: [[5, 88.3333], [10, 66.6666], [15, 45], [20, 23.95]],
//     },
//   },
// }
```

It also has `created` and `destroyed`, which count the nodes by their `Name`, `scene` when the scene has changed, and `errors`.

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

You can leave out the trait when it finds the node: `Door.isOpen` is `Door.Door.isOpen`. Booleans are `true` and `false` here.

Use `set` to put the player where the test begins:

```ts
it('walks slowly in the mud', async () => {
  using game = await createTestGame(setup)
  game.set('Player.Transform.x', 320)
  await game.advance({ steps: 30, hold: ['keyboard:ArrowRight'] })
  expect(game.get('Player.Transform.x')).toBeLessThan(370)
})
```

## Get the same result each time

- `Math.random` starts from a `seed`, which is `1`. Try other games with `createTestGame(setup, { seed: 2 })`.
- Timers of the browser do not follow game time. Use [`wait`](./tween#animate-something-else) in place of `setTimeout`.
- A system that throws makes the test fail. `throwErrors: false` logs the error and goes on.
- `using` destroys the game at the end of the test. Without this keyword, call `game.destroy()`.

::: details When can the result still change?
- **You add a system that calls `Math.random`.** Everything after it changes. Check a rule, such as "the ball stays in the room", and not the position after 500 steps.
- **You read `Date.now()` or `performance.now()`.** Add up `delta` in a trait.
- **Another browser runs the test.** JavaScript does not fix the last digit of `Math.sin` and `Math.cos`.

`Math.random` is replaced for the whole process until `game.destroy()`: do not play two games at the same time in one file.
:::

`game.findProblems()` lists silent mistakes, such as a `Velocity` in a game without the physics plugin. Expect an empty list in one test.

## Drive a game in a page

`drive(engine)` gives the same methods for a game that runs in a browser, for example from Playwright. The first step takes the game off the clock, and `release()` gives it back.

[AI agents](./agents) play your game with the same steps and the same addresses.
