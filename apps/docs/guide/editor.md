---
description: Select and change nodes in the running game, console, your own commands and debug layers
---

# Editor

`@ineka/editor` opens over your running game. You select nodes, change their values, slow time down and run your own commands.

<Example name="breakout" code="false" keys="Press the wrench, or click the game and press F2" touch="ArrowLeft ArrowRight Space" />

Try it on this game:

1. Click the paddle. In its properties, set `speed` of `Paddle` to 1000.
2. Drag a brick somewhere else.
3. Open the layers of the toolbar and turn on `Colliders` and `Velocities`.
4. Press **Ctrl+K** (⌘K on a Mac), type "speed" and choose `Speed 0.25×`.

```bash
npm install @ineka/editor
```

Add the plugin after the renderer, then press **F2** or the button in the corner of your game:

```ts
import { editorPlugin } from '@ineka/editor'

engine.use(pixiPlugin({ app }))
engine.use(editorPlugin())
```

[Your players do not get it](#in-production).

## Pick a tool

| You want | Use |
| --- | --- |
| To find a node, move it, change its values | Scene, and the select tool |
| To run a command by its name | The command palette, **Ctrl+K** |
| To see shapes, speeds, names | Debug layers |
| To read errors, or run some JavaScript | Console |
| To know what makes the game slow | [Performance](./performance) |
| To see a fast thing happen | Pause, one step, 0.1× speed |

## Change a node

- **Select** with a click in the game or in the list. Drag a node in the game to move it.
- **Select several** with **Shift** in the game, **Ctrl** in the list, or a click on a group such as "Brick (42)". An edit goes to all of them.
- **Edit** a number by dragging its name, or with the arrow keys. You can add and remove traits too.
- **Rename** with a double-click on a row. Drag a row onto another one to make it a child.
- **Copy** the selected node, or the whole scene, as JSON that [`@ineka/scene`](./scenes) can load.

The select tool takes the clicks. Turn it off to give the mouse back to the game.

::: warning Your edits are gone after a reload
The editor changes the game in memory. Once a value feels right, write it in your code.
:::

::: details Why does a value jump back after you change it?
A system computes it at each step and writes over yours. Change what it computes from, or turn the system off in the Performance window.

- The fields under "Computed", such as `worldX`, come from other ones. Change `x`.
- A `Body` keeps its speed while you drag it. Pause the game first.
:::

## Use the console

The console shows logs and errors. Its command line runs JavaScript and [your commands](#your-own-commands):

```js
engine.time.scale = 0.2
engine.get(Transform).data.x[node] = 100
nodes.forEach(id => engine.get(Transform).data.scaleX[id] = 2)
addBalls(50)
```

| Name | |
| --- | --- |
| `engine` | The engine of your game |
| `node`, `nodes` | The last selected node, and all of them |
| `$_` | The last result |
| `Transform`, `Velocity`, `Player`… | The traits of your game, by their name |
| `createNode`, `destroyNode`… | Everything that `@ineka/engine` exports |

**Tab** completes, and the up arrow brings back the previous lines. `help` lists the commands.

## Your own commands

Add the things you do again and again:

```ts
import { addCommand } from '@ineka/editor'

addCommand(engine, 'win', () => loadLevel(2), { description: 'Win the level' })

addCommand(engine, 'addBalls', (count = 3) => {
  for (let i = 0; i < count; i++)
    createBall(engine)
})
```

The palette shows the description, or the name as words: "Add balls". In the console, write `win`, or `addBalls(10)`.

Commands that you add in a [scene](./scenes) or in a [plugin](./plugins) leave with it. Anywhere else, call the function that `addCommand` returns. [Agents](./agents) and [tests](./testing) can run your commands too.

## Your own debug layers

A layer is a function that draws over the game, in the coordinates of the world. This one shows how far each cannon can shoot:

```ts
engine.debugLayers.set('Ranges', ({ engine, circle }) => {
  const cannons = engine.query(Transform, Cannon)
  const { worldX, worldY } = engine.get(Transform).data
  const { range } = engine.get(Cannon).data
  for (let i = 0; i < cannons.activeNodeCount; i++) {
    const id = cannons.activeNodes[i]
    circle(worldX[id], worldY[id], range[id])
  }
})
```

| Function | Draws |
| --- | --- |
| `line(x1, y1, x2, y2, color)` | A line |
| `rect(x, y, width, height, color)` | A rectangle, from its center |
| `circle(x, y, radius, color)` | A circle |
| `text(x, y, text, color)` | A label under the point |

In [3D](./three), these shapes lie on the ground. Add a height after the color to draw higher: `circle(x, y, 5, 'red', 3)`.

Remove a layer with `engine.debugLayers.delete('Ranges')`.

## Names and fields

Give a `Name` to your nodes to find them in the list. Nodes with the same name form a group:

```ts
createNode(engine, [Name({ value: 'Cannon' }), Transform({ x: 320, y: 30 }), Cannon()])
```

Describe in the trait how to edit its fields:

```ts
const Cannon = defineTrait({ range: 200, wait: 0 }, {
  name: 'Cannon',
  editor: {
    fields: {
      range: { type: 'slider', min: 50, max: 400, step: 10 },
      wait: { readonly: true },
    },
  },
})
```

| Hint | |
| --- | --- |
| `min`, `max` | The editor keeps the number between them |
| `step` | How much an arrow key, or a drag of one pixel, changes the number |
| `type: 'slider'` | A slider, with `min` and `max` |
| `readonly` | For what the game computes |

`editor: { hidden: true }` hides a whole trait.

## Arrange the windows

Drag a window by its header, and resize it from any edge or corner. Windows stick to the page and to each other: hold **Alt** to place them freely. From the keyboard, focus the title of a window, then use the arrow keys, with **Shift** to resize.

The editor comes back as you left it when you reload the page. To start again, choose "Reset the windows" or "Forget the settings of the editor" in the command palette.

## Chat

With [`@ineka/agent`](./agents#the-chat), the toolbar has a chat with the coding agent of your machine.

## Options

```ts
editorPlugin({
  open: true, // Start open the first time.
  hotkey: 'F4',
  paletteHotkey: 'p', // Ctrl+P or ⌘P. Set it to false for no shortcut.
  layers: { Ranges: drawRanges }, // More debug layers.
  commands: { level }, // More values for the console.
})
```

## In production

The package has two versions: the editor for development, and an empty plugin for production builds. You have nothing to remove from your code.

Bundlers choose with the `development` [export condition](https://nodejs.org/api/packages.html#community-conditions-definitions). Vite and webpack set it for you. With another bundler, add it while you develop (esbuild: `--conditions=development`), or you get the empty plugin.

To keep the editor in a build for your testers, import it, and `addCommand` too, from `@ineka/editor/always`.
