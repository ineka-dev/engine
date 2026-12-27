# @ineka/keyboard

The keyboard for [Ineka](https://github.com/ineka-dev/engine) games.

```bash
npm install @ineka/keyboard
```

```ts
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'

engine.use(keyboardPlugin({ preventDefault: true }))

engine.addSystem('fixed-step', (engine, delta) => {
  const { data } = engine.get(Transform)
  if (isKeyDown(engine, 'D') || isKeyDown(engine, 'RIGHT'))
    data.x[player] += 200 * delta
  if (isKeyPressed(engine, 'SPACE'))
    jump(player)
}, { name: 'player' })
```

A key is a place on the keyboard: `W` is above `S` on a French keyboard too. `KEYS` has the names. `SHIFT`, `CONTROL`, `ALT` and `META` mean either side, and `SHIFT_LEFT` the left one.

Keys typed in a form field do not reach the game.

## Options

| Option | Default | |
| --- | --- | --- |
| `preventDefault` | `false` | `true` stops the arrows and Space from scrolling the page. A list such as `['TAB', 'SPACE']` chooses the keys |

[Read the guide](https://ineka-dev.github.io/engine/guide/input#read-the-keyboard)
