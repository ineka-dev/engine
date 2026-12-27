# @ineka/actions

Named actions for [Ineka](https://github.com/ineka-dev/engine) games, such as "jump", on any input device. The player can change the controls.

```bash
npm install @ineka/actions @ineka/keyboard @ineka/gamepad
```

```ts
import { actionsPlugin, defineActions, getActionVector, isActionPressed } from '@ineka/actions'

const Gameplay = defineActions('gameplay', {
  jump: ['keyboard:Space', 'gamepad:A'],
  move: {
    left: ['keyboard:KeyA', 'keyboard:ArrowLeft', 'gamepad:LEFT_X-'],
    right: ['keyboard:KeyD', 'keyboard:ArrowRight', 'gamepad:LEFT_X+'],
  },
})

engine.use(keyboardPlugin())
engine.use(gamepadPlugin())
engine.use(actionsPlugin([Gameplay]))

engine.addSystem('fixed-step', (engine, delta) => {
  const { data } = engine.get(Transform)
  data.x[player] += getActionVector(engine, Gameplay.move).x * 200 * delta
  if (isActionPressed(engine, Gameplay.jump))
    jump(player)
}, { name: 'player' })
```

A control is `device:control`: a `KeyboardEvent.code` for `keyboard`, a button or a direction of a stick for `gamepad`, a button for `pointer`.

## Change the controls

```ts
const control = await waitForControl(engine)
if (control && findConflicts(engine, Gameplay, control).length === 0) {
  replaceBinding(engine, Gameplay.jump, 'keyboard:Space', control)
  localStorage.setItem('bindings', JSON.stringify(saveBindings(engine)))
}
```

`loadBindings` restores them, and `resetBindings` puts the defaults back.

## Menus

Define one set for each situation, and turn them on and off with `setActionsEnabled(engine, Gameplay, false)`.

[Read the guide](https://ineka-dev.github.io/engine/guide/input#actions)
