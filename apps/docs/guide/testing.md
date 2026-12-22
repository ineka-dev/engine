# Testing

`@ineka/test` plays your game from a test: without a browser, without waiting, and with the same result each time.

```bash
npm install -D @ineka/test vitest
```

```ts
import { createTestGame } from '@ineka/test'
import { expect, it } from 'vitest'
import { setupGame } from '../src/game'

it('breaks bricks', async () => {
  using game = await createTestGame(setupGame, { files: 'public' })

  await game.advance({ press: ['gameplay.launch'], steps: 1 })
  await game.until('count(Brick) < 50')

  expect(game.get('Ball.Ball.isHeld')).toBe(false)
})
```

---

## 1. Split the Setup

A test has no screen and no sound. Put everything else in a function that both the game and the tests call:

```ts
// src/game.ts
export async function setupGame(engine: Engine): Promise<void> {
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
await setupGame(engine)
```

Nodes can keep their `Shape`, `Sprite` and `Text`: without the plugin, they are only data.

`files` is the folder that `fetch` reads, for levels in JSON.

---

## 2. Play

| | |
| --- | --- |
| `await game.advance({ steps })` | Runs exact steps: 60 are one second |
| `await game.advance({ until, steps })` | Stops when a condition is true, or after `steps` |
| `await game.until(condition)` | The same, but fails when it never becomes true |
| `hold: ['gameplay.move.right']` | Held all along. An action, or a control such as `keyboard:ArrowRight` |
| `press: ['gameplay.jump']` | Pressed on the first step only |
| `watch: ['Player.Transform.y']` | Values to follow |

`advance` tells what has happened:

```ts
const report = await game.advance({ steps: 60, hold: ['gameplay.move.right'], watch: ['Player.Transform.x'] })
// {
//   steps: 60,
//   destroyed: { Coin: 1 },
//   watched: { 'Player.Transform.x': { from: 0, to: 220, min: 0, max: 220, samples: [[5, 18.3], [10, 36.7], …] } },
// }
```

Conditions are functions, or short texts: `Player.Transform.x > 100`, `count(Brick) == 0`, `scene == "level"`, `!Player.Player.isGrounded`, joined with `&&`.

---

## 3. Read and Write Values

An address is a node, a trait, then a field. The node is found by its `Name`, or else by one of its traits, or by its number. `[Brick]` is only the trait:

```ts
game.get('Player.Transform.x')
game.set('Ball.Velocity.y', -300)
game.get('#12.Health.value')
game.count('Brick')
game.find('Player') // Its node, for the rest of the engine
```

Start from the state to try, instead of playing up to it: put the player next to the door with one coin left.

---

## 4. What Makes It Reliable

- `Math.random` starts from a `seed`, the same for each test. Change it with `createTestGame(setup, { seed: 2 })`.
- A system that fails makes the test fail. The engine alone would only log it.
- An address that leads nowhere is an error that gives close names, and not `undefined`.
- `using` destroys the game at the end of the test. Without it, call `game.destroy()`.

To drive a game that runs in a page, for example with Playwright, use `drive(engine)`: it has the same methods.
