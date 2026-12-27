# @ineka/gamepad

Gamepads for [Ineka](https://github.com/ineka-dev/engine) games.

```bash
npm install @ineka/gamepad
```

```ts
import { gamepadPlugin, getAxis, isPadPressed, vibratePad } from '@ineka/gamepad'

engine.use(gamepadPlugin())
engine.on('gamepadDisconnected', () => engine.pause())

engine.addSystem('fixed-step', (engine, delta) => {
  const { data } = engine.get(Transform)
  data.x[player] += getAxis(engine, 'LEFT_X') * 200 * delta
  if (isPadPressed(engine, 'A')) {
    jump(player)
    vibratePad(engine, { duration: 100, strong: 0.3 })
  }
}, { name: 'player' })
```

The functions read the first connected gamepad. To read another one, give its index from `getPads(engine)`: `isPadDown(engine, 'A', 1)`.

A direction of a stick can be read as a button: `isPadPressed(engine, 'LEFT_Y-')` is the left stick pushed up. `getTrigger(engine, 'RT')` goes from 0 to 1.

## Options

| Option | Default | |
| --- | --- | --- |
| `deadzone` | `0.15` | How far the player has to push a stick before it counts, from 0 to 1 |

[Read the guide](https://ineka-dev.github.io/engine/guide/input#read-a-gamepad)
