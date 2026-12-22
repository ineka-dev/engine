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

A key is a place on the keyboard: `W` is above `S` on every keyboard, whatever is printed on it. All the names are in `KEYS`. `SHIFT`, `CONTROL`, `ALT` and `META` are either side, and `SHIFT_LEFT` is only the left one.

Keys typed in a form field are ignored, and every key is released when the page loses the focus.

## Options

| Option | Default | |
| --- | --- | --- |
| `preventDefault` | `false` | `true` stops the arrows and Space from scrolling the page. A list such as `['TAB', 'SPACE']` chooses the keys. |
