# Input

Each device is a separate package. Install the ones your game needs:

| Package | For |
| --- | --- |
| `@ineka/keyboard` | The keyboard |
| `@ineka/gamepad` | Gamepads |
| `@ineka/pointer` | The mouse, touch and pens |
| `@ineka/actions` | Named actions over all of them, that the player can change |

For a small game, read the devices directly. When the same action has several controls, or when the player can choose them, use [actions](#actions).

---

## 1. Down, Pressed, Released

All devices answer the same three questions:

- **Down**: is it held now? For a move, or a shot that repeats.
- **Pressed**: did it just go down? For a jump, or a menu.
- **Released**: did it just go up? For a shot that is charged.

You can ask them in any system. A press is seen by **exactly one** `fixed-step` and by **exactly one** frame, on a slow or a fast screen, even if the key goes up before the next frame.

`fixed-step` and `step` systems stop while the engine is paused, but devices are still read. To close a pause menu, use an `input` system that runs after the device (or after `actions`):

```ts
engine.addSystem('input', () => {
  if (!isKeyPressed(engine, 'ESCAPE'))
    return
  if (engine.isPaused)
    engine.resume()
  else
    engine.pause()
}, { name: 'pause', after: 'keyboard' })
```

---

## 2. Keyboard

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

- A key is a **place** on the keyboard, not a letter. `W`, `A`, `S` and `D` are always together, also on a French keyboard, where they write Z, Q, S and D.
- `SHIFT`, `CONTROL`, `ALT` and `META` are either side. Add `_LEFT` or `_RIGHT` for only one.
- `preventDefault: true` stops the arrows and Space from scrolling the page. Give a list to choose the keys: `['SPACE', 'TAB']`.
- Keys typed in a form field are ignored. When the page loses the focus, all keys are released.

---

## 3. Gamepad

```ts
import { gamepadPlugin, getAxis, getTrigger, isPadPressed, vibratePad } from '@ineka/gamepad'

engine.use(gamepadPlugin())

engine.addSystem('fixed-step', (engine, delta) => {
  const { data } = engine.get(Transform)
  const speed = 200 + getTrigger(engine, 'RT') * 200
  data.x[player] += getAxis(engine, 'LEFT_X') * speed * delta
  if (isPadPressed(engine, 'A'))
    vibratePad(engine, { duration: 100 })
}, { name: 'player' })
```

The names of the buttons are the ones of an Xbox controller. Left and up are negative on a stick. A direction of a stick is also a button, which is useful in a menu: `isPadPressed(engine, 'LEFT_Y-')` is up.

A stick rarely rests exactly at 0. Below the `deadzone` (0.15 by default) it counts as 0, and its values start from 0 after it.

### Several players

Without an index, the functions read the first connected gamepad. `getPads` gives all of them:

```ts
for (const pad of getPads(engine)) {
  if (isPadPressed(engine, 'START', pad.index))
    addPlayer(pad.index)
}

engine.on('gamepadDisconnected', () => engine.pause())
```

Browsers only show a gamepad once the player has pressed a button on it.

---

## 4. Mouse and Touch

```ts
import { getPointer, isPointerPressed, pointerPlugin } from '@ineka/pointer'

engine.use(pointerPlugin())

engine.addSystem('step', (engine) => {
  const pointer = getPointer(engine)
  if (!pointer)
    return // Nothing is over the game

  const { x, y } = pointer.world
  aimAt(turret, x, y)
  if (isPointerPressed(engine))
    shoot(turret)
}, { name: 'aim' })
```

A pointer has two positions:

- `pointer.world` is in the world, like a `Transform`. It follows the camera, even when the mouse does not move.
- `pointer.view` is on the screen of the game. Use it for what does not move with the camera.

A finger holds the `LEFT` button. The other ones are `RIGHT`, `MIDDLE`, `BACK` and `FORWARD`. To use the right button, install the plugin with `blockContextMenu: true`.

### A button

```ts
engine.addSystem('step', (engine) => {
  const { container } = engine.get(Render).data
  container[playButton]!.alpha = isPointerOver(engine, playButton) ? 1 : 0.8
  if (isNodeClicked(engine, playButton))
    startGame()
}, { name: 'play button' })
```

Both use the rectangle around what the node draws. If two nodes overlap, both are clicked.

### Several fingers

`getPointers` gives all of them. Here, a finger on the left half moves the player, while another one shoots:

```ts
for (const pointer of getPointers(engine)) {
  const isLeft = pointer.view.x < engine.context.view!.width / 2
  if (isLeft && isPointerDown(engine, 'LEFT', pointer))
    moveTowards(player, pointer.world)
  if (!isLeft && isPointerPressed(engine, 'LEFT', pointer))
    shoot(player)
}
```

`pointer.id` stays the same until the finger is lifted.

### The wheel

`getWheel(engine)` is how far the wheel has just turned: about 100 for a notch, positive downwards. Use `preventScroll: true` to keep the page still.

---

## 5. Actions {#actions}

With actions, the game asks for a *jump*, not for the Space key:

```ts
import { actionsPlugin, defineActions, getActionVector, isActionPressed } from '@ineka/actions'

export const Gameplay = defineActions('gameplay', {
  jump: ['keyboard:Space', 'gamepad:A', 'pointer:LEFT'],
  move: {
    left: ['keyboard:KeyA', 'keyboard:ArrowLeft', 'gamepad:LEFT_X-'],
    right: ['keyboard:KeyD', 'keyboard:ArrowRight', 'gamepad:LEFT_X+'],
    up: ['keyboard:KeyW', 'keyboard:ArrowUp', 'gamepad:LEFT_Y-'],
    down: ['keyboard:KeyS', 'keyboard:ArrowDown', 'gamepad:LEFT_Y+'],
  },
})

engine.use(keyboardPlugin())
engine.use(gamepadPlugin())
engine.use(pointerPlugin())
engine.use(actionsPlugin([Gameplay]))

engine.addSystem('fixed-step', (engine, delta) => {
  const { data } = engine.get(Transform)
  const { x, y } = getActionVector(engine, Gameplay.move)
  data.x[player] += x * 200 * delta
  data.y[player] += y * 200 * delta
  if (isActionPressed(engine, Gameplay.jump))
    jump(player)
}, { name: 'player' })
```

A list makes a **button**. Read it with `isActionDown`, `isActionPressed`, `isActionReleased`, and `getActionValue` for a trigger. Directions make a **vector**. Read it with `getActionVector`: a diagonal is not faster.

An action is pressed once, even when two controls hold it. It is released when the last one is.

### Names of the controls

A control is `device:control`:

| Device | Controls |
| --- | --- |
| `keyboard` | The [`KeyboardEvent.code`](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values): `KeyW`, `Space`, `ArrowUp`, `ShiftLeft`, or `Shift` for either side |
| `gamepad` | A button (`A`, `RT`, `START`) or a direction of a stick (`LEFT_X-`, `LEFT_Y+`) |
| `pointer` | A button (`LEFT`, `RIGHT`) or the wheel (`WHEEL_UP`, `WHEEL_DOWN`) |

These names are not checked by TypeScript. Open the console: a device warns about a name that it does not know, except for a misspelled key such as `Spcae`.

### A game and its menu

Define one set for each situation. The same control can be in both:

```ts
export const Menu = defineActions('menu', {
  confirm: ['keyboard:Enter', 'gamepad:A'],
})

engine.use(actionsPlugin([Gameplay, Menu]))

function openMenu() {
  setActionsEnabled(engine, Gameplay, false)
  setActionsEnabled(engine, Menu, true)
  engine.pause()
}
```

A button that is held when its set is turned on has to be pressed again. The A button that closes the menu does not make the player jump.

### Let the player choose

```ts
async function changeJump(previous: Control) {
  const control = await waitForControl(engine) // Escape cancels it
  if (!control)
    return

  const [other] = findConflicts(engine, Gameplay, control)
  if (other) {
    showMessage(`Already used by ${other.name}`)
    return
  }
  replaceBinding(engine, Gameplay.jump, previous, control)
  localStorage.setItem('bindings', JSON.stringify(saveBindings(engine)))
}
```

No action works while the engine waits for a control. `getBindings(engine, Gameplay.jump)` gives what to show in the menu, and `setBindings` changes all the controls of an action at once.

When the game starts, restore what was saved:

```ts
loadBindings(engine, JSON.parse(localStorage.getItem('bindings') ?? 'null'))
```

Only what the player has changed is saved. `resetBindings(engine)` puts the defaults back, for everything, a set or an action.

---

## 6. Your Own Device

Actions read any device in `engine.inputs`. A plugin can add one, for example the buttons of a touch screen. See `InputDevice` in the API reference, and [Writing a Plugin](./plugins.md).

```ts
engine.inputs.set('screen', device)

defineActions('gameplay', { jump: ['keyboard:Space', 'screen:JUMP'] })
```

`InputState`, from `@ineka/engine`, does the work for the buttons: call `press` and `release`, and it answers like the other devices.
