---
description: Buttons for the pointer, a title screen, a pause menu, and when to use HTML
---

# Menus and pause

A button, a title screen and a pause menu, made with nodes.

## Make a button

```ts
const Button = defineTrait({ onClick: (() => {}) as () => void }, { name: 'Button', transient: true })

function createButton(engine: Engine, y: number, text: string, onClick: () => void): NodeId {
  return createNode(engine, [
    Button({ onClick }),
    Transform({ x: 320, y }),
    Shape({ width: 180, height: 44, cornerRadius: 8, color: '#2b90ff' }),
    Text({ text, size: 18, color: '#ffffff' }),
    Display({ z: 10 }),
  ])
}
```

`transient: true` keeps the trait out of [saved games](./saving), since a function cannot be saved.

[`@ineka/pointer`](./input) tells you when the player clicks on it:

```ts
const buttonSystem = defineSystem([Button, Display], (engine, delta, id, button, display) => {
  display.data.alpha[id] = isPointerOver(engine, id) ? 0.8 : 1
  if (isNodeClicked(engine, id))
    button.data.onClick[id]()
})

engine.use(pointerPlugin())
engine.addSystem('input', buttonSystem, { name: 'buttons', after: 'pointer' })
```

Use the `input` phase. `fixed-step` and `step` do not run while the game is paused, so a button would not answer there.

::: details What counts as a click?
The left button, or a finger, went down on the node and came up on it. The area is the rectangle around what the node draws, without its children. If two buttons overlap, both hear the click. To choose one, find the highest first:

```ts
let top = NO_NODE
for (let i = 0; i < buttons.activeNodeCount; i++) {
  const id = buttons.activeNodes[i]
  if (isPointerOver(engine, id) && (top === NO_NODE || z[id] > z[top]))
    top = id
}
```
:::

## Go from one screen to another

Make each screen a [scene](./scenes). `switchScene` removes the nodes and the systems of the old one:

```ts
const Title = defineScene({
  name: 'title',
  enter(engine) {
    engine.resume()
    createNode(engine, [Transform({ x: 320, y: 120 }), Text({ text: 'My game', size: 40 })])
    createButton(engine, 220, 'Play', () => void switchScene(engine, Game))
  },
})
```

Add `buttonSystem` outside of the scenes, so that it stays for all of them.

## Pause

`engine.pause()` stops the game and keeps drawing it. Put this in the `enter` of your game scene:

```ts
let menu: NodeId[] = []

function togglePause(): void {
  if (engine.isPaused) {
    engine.resume()
    menu.forEach(node => destroyNode(engine, node))
    menu = []
    return
  }
  engine.pause()
  menu = [
    createButton(engine, 150, 'Continue', togglePause),
    createButton(engine, 210, 'Quit', () => void switchScene(engine, Title)),
  ]
}

engine.addSystem('input', () => {
  if (isKeyPressed(engine, 'ESCAPE'))
    togglePause()
}, { name: 'pause', after: 'keyboard' })
```

A pause goes on across scenes, which is why `Title` calls `engine.resume()`.

To pause when the player leaves the tab, add a listener. The scene removes it when it ends:

```ts
function pauseWhenHidden(): void {
  if (document.hidden && !engine.isPaused)
    togglePause()
}
document.addEventListener('visibilitychange', pauseWhenHidden)
return () => document.removeEventListener('visibilitychange', pauseWhenHidden)
```

::: details Animate a menu while the game is paused
Tweens stop with the game, and `delta` is 0. Read the real clock in an `input` system:

```ts
let last = performance.now()

engine.addSystem('input', (engine) => {
  const now = performance.now()
  const seconds = Math.min(0.1, (now - last) / 1000)
  last = now
  const { scaleX, scaleY } = engine.get(Transform).data
  for (const node of menu) {
    // Half of the way every 0.05 s, at any frame rate.
    scaleX[node] += (1 - scaleX[node]) * (1 - 2 ** (-seconds / 0.05))
    scaleY[node] = scaleX[node]
  }
}, { name: 'menu-animation' })
```
:::

## Canvas or HTML?

| You want | Use |
| --- | --- |
| A title and a few buttons, in the style of the game | Nodes, as above |
| A text field, a long list, a settings page | HTML over the canvas |
| A menu that works with a screen reader | HTML |

For HTML, put the canvas and the menu in the same container:

```html
<div style="position: relative">
  <div id="game"></div>
  <dialog id="settings">…</dialog>
</div>
```

Open it with `settings.showModal()`, and pause the engine at the same time.
