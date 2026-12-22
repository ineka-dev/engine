# @ineka/test

Plays an [Ineka](https://github.com/ineka-dev/engine) game from a test: without a browser, without waiting, and with the same result each time.

```sh
npm install -D @ineka/test
```

```ts
import { createTestGame } from '@ineka/test'

using game = await createTestGame(setupGame, { files: 'public' })
await game.advance({ steps: 60, hold: ['gameplay.move.right'] })
expect(game.get('Player.Transform.x')).toBeGreaterThan(200)
await game.until('count(Coin) == 0')
```

`setupGame(engine)` installs the plugins of the game, without the renderer, and starts the first scene.

[Read the guide](https://ineka-dev.github.io/engine/guide/testing)
