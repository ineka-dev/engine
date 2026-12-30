---
description: Keyboard, gamepad, mouse and touch, and named actions that players can change
---

# Input

Read each device from your systems, or name your actions once, such as "jump", and let the player choose the controls.

<Example name="input" region="rebind" keys="Space jumps. Click the button, then press another key" touch="Space KeyJ" />

Install the packages that your game needs:

| Package | For |
| --- | --- |
| `@ineka/keyboard` | The keyboard |
| `@ineka/gamepad` | Gamepads |
| `@ineka/pointer` | The mouse, touch and pens |
| `@ineka/actions` | [Named actions](#actions) over all of them |

## Down, pressed or released

| Question | Meaning | Good for |
| --- | --- | --- |
| Down | Is it held now? | A move, a shot that repeats |
| Pressed | Did it go down since the last time? | A jump, a menu |
| Released | Did it go up since the last time? | A charged shot |

You can ask in any system. Each press is seen by one `fixed-step` and by one frame, on any screen.

::: details How a press is seen once
A 144 Hz screen draws two or three frames per fixed step, and a 30 Hz screen draws one frame for two steps. Each device keeps two views of its buttons, one for the frames and one for `fixed-step`:

| Situation | What your systems see |
| --- | --- |
| A tap shorter than a frame | Down, pressed and released, in the same frame |
| Three frames before a fixed step | The press waits for this step |
| Two fixed steps in one frame | The press is in the first one |
| The game is paused | The frames see the press. The steps do not get it later |
:::

## Read the keyboard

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

`preventDefault: true` stops the arrows and Space from scrolling the page.

- **A key is a place on the keyboard.** `W`, `A`, `S` and `D` stay together on a French keyboard.
- **`SHIFT`, `CONTROL`, `ALT` and `META` mean either side.** Add `_LEFT` or `_RIGHT` for one of them.
- **`'1'` is above the letters.** `'NUMPAD_1'` is on the numeric keypad.
- **Keys typed in a form field do not reach the game.**

## Read a gamepad

```bash
npm install @ineka/gamepad
```

```ts
import { gamepadPlugin, getAxis, getTrigger, isPadPressed } from '@ineka/gamepad'

engine.use(gamepadPlugin())

engine.addSystem('fixed-step', (engine, delta) => {
  const speed = 200 + getTrigger(engine, 'RT') * 200
  engine.get(Transform).data.x[player] += getAxis(engine, 'LEFT_X') * speed * delta
  if (isPadPressed(engine, 'A'))
    jump(player)
}, { name: 'player' })
```

Buttons have the names of an Xbox controller. `getAxis` goes from -1 to 1, with left and up negative, and `getTrigger` from 0 to 1. A direction of a stick is also a button: `isPadPressed(engine, 'LEFT_Y-')` is up. `vibratePad(engine, { duration: 100 })` makes the gamepad vibrate.

The player has to push a stick by 0.15 before it counts. Change it with `gamepadPlugin({ deadzone: 0.2 })`.

::: warning The gamepad is plugged in, but nothing happens
Browsers show a gamepad once the player has pressed a button on it. Write "Press a button" on your title screen. An iframe of another site also needs `allow="gamepad"`.
:::

For several players, `getPads` gives all the gamepads:

```ts
for (const pad of getPads(engine)) {
  if (isPadPressed(engine, 'START', pad.index))
    addPlayer(pad.index)
}

engine.on('gamepadDisconnected', () => engine.pause())
```

## Follow the mouse or a finger

```bash
npm install @ineka/pointer
```

A pointer is a mouse, a pen or a finger over the game. `getPointer` returns `null` when there is none:

```ts
import { getPointer, isPointerPressed, pointerPlugin } from '@ineka/pointer'

engine.use(pointerPlugin())

engine.addSystem('step', (engine) => {
  const pointer = getPointer(engine)
  if (pointer && isPointerPressed(engine))
    createTarget(engine, pointer.world.x, pointer.world.y)
}, { name: 'pointer' })
```

- `pointer.world` is a place in the world. It follows the [camera](./camera).
- `pointer.view` is a place on the screen of the game, for a joystick or a menu.

The other buttons are `RIGHT`, `MIDDLE`, `BACK` and `FORWARD`. To use the right one, install `pointerPlugin({ blockContextMenu: true })`.

### Click on a node

```ts
engine.addSystem('step', (engine) => {
  const { alpha } = engine.get(Display).data
  alpha[playButton] = isPointerOver(engine, playButton) ? 1 : 0.8
  if (isNodeClicked(engine, playButton))
    startGame()
}, { name: 'play button' })
```

Both use the rectangle around what the node draws. For the exact shape of a `Collider`, use [`queryPoint`](./collision#find-what-is-around).

### Use several fingers

Here, a finger on the left half moves the player while another one shoots:

```ts
for (const pointer of getPointers(engine)) {
  const isLeft = pointer.view.x < engine.context.view!.width / 2
  if (isLeft && isPointerDown(engine, 'LEFT', pointer))
    moveTowards(player, pointer.world)
  if (!isLeft && isPointerPressed(engine, 'LEFT', pointer))
    shoot(player)
}
```

### Read the wheel

`getWheel(engine)` is how far the wheel has turned: about 100 for a notch, positive downwards. Install `pointerPlugin({ preventScroll: true })` to keep the page still.

## Name your actions {#actions}

Your game asks for a jump, and a list says which controls make one:

```bash
npm install @ineka/actions
```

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

| You write | You get | Read it with |
| --- | --- | --- |
| A list | A button | `isActionDown`, `isActionPressed`, `isActionReleased`, or `getActionValue` for a trigger |
| Directions | A vector | `getActionVector`. A diagonal is not faster than a straight line |

Actions ignore a device that you did not install.

### Write the name of a control

| Device | Controls |
| --- | --- |
| `keyboard` | The [`KeyboardEvent.code`](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values): `KeyW`, `Space`, `ArrowUp`, `ShiftLeft`, or `Shift` for either side |
| `gamepad` | A button (`A`, `RT`, `START`) or a direction of a stick (`LEFT_X-`, `LEFT_Y+`) |
| `pointer` | A button (`LEFT`, `RIGHT`) or the wheel (`WHEEL_UP`, `WHEEL_DOWN`) |

If you misspell a name, the console tells you: `The keyboard has no control "Spcae": use "Space"`.

### Separate the game from its menu

Define one set for each situation. The same control can be in both:

```ts
export const Menu = defineActions('menu', {
  confirm: ['keyboard:Enter', 'gamepad:A'],
})

engine.use(actionsPlugin([Gameplay, Menu]))
setActionsEnabled(engine, Menu, false)

function openMenu() {
  setActionsEnabled(engine, Gameplay, false)
  setActionsEnabled(engine, Menu, true)
  engine.pause()
}
```

If the player holds a button while you turn its set on, they have to press it again. The A that closes the menu does not make the player jump.

### Let the player choose the keys

`waitForControl` gives the next control that the player uses, or `null` if they press Escape:

```ts
async function changeJump(previous: Control) {
  const control = await waitForControl(engine)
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

To accept some devices only, add `{ devices: ['keyboard', 'pointer'] }`. Escape still cancels, unless you choose another control with `cancel`.

Restore the choices when the game starts:

```ts
loadBindings(engine, JSON.parse(localStorage.getItem('bindings') ?? 'null'))
```

`saveBindings` holds what the player has changed. `resetBindings(engine)` puts the defaults back.

To add a device of your own, such as the buttons of a touch screen, see [Writing a plugin](./plugins#work-with-the-other-packages).
