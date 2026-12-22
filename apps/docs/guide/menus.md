---
description: A title screen, buttons and a pause menu
---

# Menus and pause

A title screen, buttons, and a pause menu over the game.

<Example name="menus" keys="Click Play, then press Escape" touch="Escape" code="false" />

## Make a button

A button is a `Shape`, a `Text` and a function to call:

<Example name="menus" region="button" game="false" />

`isPointerOver` and `isNodeClicked` come from [`@ineka/pointer`](./input) and use the rectangle around what the node draws. `transient: true` keeps the trait out of [saved games](./saving), since a function cannot be saved.

Add the system to the `input` phase:

```ts
engine.addSystem('input', buttonSystem, { name: 'buttons', after: 'pointer' })
```

::: warning In step, the buttons of the pause menu would be dead
`fixed-step` and `step` don't run while the game is paused. The `input` phase does, and `after: 'pointer'` makes sure that you read the click of this frame.
:::

## Go from one screen to another

Each screen is a [scene](./scenes). `switchScene` removes the nodes and the systems of the old one:

<Example name="menus" region="scenes" game="false" />

## Pause

`engine.pause()` stops the game and keeps drawing it. The menu is a few nodes on top, that you destroy when the player continues:

<Example name="menus" region="pause" game="false" />

Call `engine.resume()` when a scene starts. If the player quits from the pause menu, the engine is still paused when the next scene begins.

Pause for the player when they look away:

```ts
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !engine.isPaused)
    togglePause()
})
```

## Canvas or HTML?

| You want | Use |
| --- | --- |
| A title and three buttons, with your art and your effects | Nodes, as above |
| A text field, a long list, a settings page | HTML over the canvas |
| Players who use a screen reader | HTML |

HTML gives you text fields, scrolling and accessibility for free. Put the canvas and the menu in the same container:

```html
<div style="position: relative">
  <div id="game"></div>
  <dialog id="settings">…</dialog>
</div>
```

Open it with `settings.showModal()`, and pause the engine at the same time.
