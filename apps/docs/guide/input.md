---
description: Keyboard, gamepad, mouse and touch, and named actions that players can change
---

# Input

Input is what the player does with a keyboard, a gamepad, a mouse or a finger. You can read each device from your systems, or name your actions once, such as "jump", and let the player choose the controls.

<Example name="input" region="rebind" keys="Space jumps. Click the button, then press another key" touch="Space KeyJ" />

Each device is a package. Install the ones your game needs:

```bash
npm install @ineka/keyboard
```

| Package | For |
| --- | --- |
| `@ineka/keyboard` | The keyboard |
| `@ineka/gamepad` | Gamepads |
| `@ineka/pointer` | The mouse, touch and pens |
| `@ineka/actions` | Named actions over all of them, that the player can change |

Read a device directly for a prototype or a game with one control. Use [actions](#actions) as soon as "jump" has two buttons, or if you plan a menu to change the keys.

## Down, pressed or released

All devices answer the same three questions:

| Question | Meaning | Good for |
| --- | --- | --- |
| Down | Is it held now? | A move, a shot that repeats |
| Pressed | Did it go down since the last time? | A jump, a menu |
| Released | Did it go up since the last time? | A charged shot |

You can ask in any system. One `fixed-step` and one frame see each press, on a slow or a fast screen.

::: tip Read the keys of a pause menu in the input phase
`fixed-step` and `step` systems stop while the engine is paused, so they cannot see the key that resumes the game. Put this system in the `input` phase, after the device:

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

With actions, write `after: 'actions'`. [Menus and pause](./menus) builds the rest.
:::

::: details Why a press is never lost, and never seen twice
A screen of 144 Hz draws two or three frames for one fixed step, and a screen of 30 Hz draws one frame for two steps. With a single "pressed in this frame" flag, `fixed-step` would lose jumps on the first one and jump twice on the second.

Each device keeps two views of its buttons, one for the frames and one for `fixed-step`. The `input` phase, at the start of a frame, moves the new events to the first view and copies them in a list. The next fixed step takes everything from that list. `isKeyPressed` looks at `engine.phase` to choose the view.

| Situation | What your systems see |
| --- | --- |
| A tap shorter than a frame | Down, pressed and released, in the same frame |
| Three frames before a fixed step | The press waits for this step |
| Two fixed steps in one frame | The press is in the first one |
| The game is paused | The frames see the press. The steps do not get it later |

Your own device gets all this with `InputState`. Source: [`InputState.ts`](https://github.com/ineka-dev/engine/blob/main/packages/engine/src/core/InputState.ts).
:::

## Read the keyboard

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

`preventDefault: true` stops the arrows and Space from scrolling the page. Give a list to choose the keys: `['SPACE', 'TAB']`.

- **A key is a place on the keyboard.** `W`, `A`, `S` and `D` stay together on a French keyboard, where they write Z, Q, S and D.
- **`SHIFT`, `CONTROL`, `ALT` and `META` mean either side.** Add `_LEFT` or `_RIGHT` for only one.
- **There are two rows of digits.** Write `isKeyPressed(engine, '1')` for the 1 above the letters, and `'NUMPAD_1'` for the one on the numeric keypad.
- **Keys typed in a form field do not reach the game.** When the page loses the focus, the plugin releases all the keys.

[Move a player](./movement) turns these keys into a character.

## Read a gamepad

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

The buttons have the names of an Xbox controller, and `A` is the bottom one on every gamepad. `getAxis` goes from -1 to 1, with left and up negative. `getTrigger` goes from 0 to 1.

A direction of a stick is also a button, which helps in a menu: `isPadPressed(engine, 'LEFT_Y-')` is up. `vibratePad(engine, { duration: 100 })` makes the gamepad vibrate.

A stick rarely rests at 0. The `deadzone` is how far the player has to push it before it counts: 0.15 by default. Change it with `gamepadPlugin({ deadzone: 0.2 })`.

::: warning The gamepad is plugged in, but nothing happens
Browsers only show a gamepad once the player has pressed a button on it. Write "Press a button" on your title screen. In an iframe of another site, the iframe also needs `allow="gamepad"`.
:::

### Several players

Without an index, the functions read the first connected gamepad. `getPads` gives all of them:

```ts
for (const pad of getPads(engine)) {
  if (isPadPressed(engine, 'START', pad.index))
    addPlayer(pad.index)
}

engine.on('gamepadDisconnected', () => engine.pause())
```

## Follow the mouse or a finger

A pointer is a mouse, a pen or a finger over the game. `getPointer` returns `null` when there is none, which is most of the time on a phone:

```ts
import { getPointer, isPointerPressed, pointerPlugin } from '@ineka/pointer'

engine.use(pointerPlugin())

engine.addSystem('step', (engine) => {
  const pointer = getPointer(engine)
  if (pointer && isPointerPressed(engine))
    createTarget(engine, pointer.world.x, pointer.world.y)
}, { name: 'pointer' })
```

- `pointer.world` is a place in the world, like a `Transform`. It follows the [camera](./camera), even when the mouse does not move.
- `pointer.view` is a place on the screen of the game. Use it for what does not move with the camera, such as a joystick.

A finger holds the `LEFT` button, which is the default. The other ones are `RIGHT`, `MIDDLE`, `BACK` and `FORWARD`. To use the right button, install `pointerPlugin({ blockContextMenu: true })`, or the browser opens its menu.

### Click on a node

`isNodeClicked` is true when the left button goes down, then up, on the same node. `isPointerOver` tells you when to light it up:

```ts
engine.addSystem('step', (engine) => {
  const { alpha } = engine.get(Display).data
  alpha[playButton] = isPointerOver(engine, playButton) ? 1 : 0.8
  if (isNodeClicked(engine, playButton))
    startGame()
}, { name: 'play button' })
```

Both use the rectangle around what the node draws, without its children. If two nodes overlap, one click counts for both, but a hidden node gets none. To test the exact shape of a node that has a `Collider`, use [`queryPoint`](./collision#find-what-is-around).

### Use several fingers

`getPointers` gives all of them. Here, a finger on the left half moves the player while another one shoots:

```ts
for (const pointer of getPointers(engine)) {
  const isLeft = pointer.view.x < engine.context.view!.width / 2
  if (isLeft && isPointerDown(engine, 'LEFT', pointer))
    moveTowards(player, pointer.world)
  if (!isLeft && isPointerPressed(engine, 'LEFT', pointer))
    shoot(player)
}
```

`pointer.id` stays the same until the player lifts the finger.

### Read the wheel

`getWheel(engine)` is how far the wheel has turned since the last time: about 100 for a notch, positive downwards. Install `pointerPlugin({ preventScroll: true })` to keep the page still.

## Name your actions {#actions}

With `@ineka/actions`, your game asks for a jump, and a list says which controls make one. You can then support a second device without touching your systems.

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

An action is pressed once, even when two controls hold it. It is released when the player lets go of the last one. The action ignores a device that you did not install.

### Write the name of a control

A control is `device:control`:

| Device | Controls |
| --- | --- |
| `keyboard` | The [`KeyboardEvent.code`](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values): `KeyW`, `Space`, `ArrowUp`, `ShiftLeft`, or `Shift` for either side |
| `gamepad` | A button (`A`, `RT`, `START`) or a direction of a stick (`LEFT_X-`, `LEFT_Y+`) |
| `pointer` | A button (`LEFT`, `RIGHT`) or the wheel (`WHEEL_UP`, `WHEEL_DOWN`) |

TypeScript does not check these names, but the devices do. If a control does nothing, look in the console for a message such as `The keyboard has no control "Spcae": use "Space"`.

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

All the sets are on at the start. If the player holds a button while you turn its set on, they have to press it again: the A that closes the menu does not make the player jump.

### Let the player choose the keys

`waitForControl` gives the next control that the player uses, or `null` if they press Escape. Your actions do nothing until then. The example at the top of this page uses it for one key. With several controls for each action, replace one of them, and check that no other action has it:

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

Restore the choices when the game starts:

```ts
loadBindings(engine, JSON.parse(localStorage.getItem('bindings') ?? 'null'))
```

`saveBindings` only holds what the player has changed, so the other actions follow the defaults of your next version. `resetBindings(engine)` puts the defaults back.

## Add your own device

Actions read any device in `engine.inputs`. A [plugin](./plugins) can add one, for example the buttons of a touch screen:

```ts
engine.inputs.set('screen', device)

defineActions('gameplay', { jump: ['keyboard:Space', 'screen:JUMP'] })
```

`device` is an `InputDevice`, described in the API reference. For its buttons, use `InputState` from `@ineka/engine`: call `press` and `release` on it, and it answers "pressed" and "released" with the same rules as the other devices.
