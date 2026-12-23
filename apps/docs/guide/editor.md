---
description: Select and change nodes in the running game, console, your own commands and debug layers
---

# Editor

Is the jump too high? With the editor, you change it while the game runs, until it feels right. `@ineka/editor` opens over your game: you select nodes, change their values, slow time down and run your own commands.

<Example name="breakout" code="false" keys="Press the wrench, or click the game and press F2" touch="ArrowLeft ArrowRight Space" />

Try it on this game:

1. Click the paddle at the bottom. Its properties open: scroll down to `Paddle`, and set `speed` to 1000.
2. Drag a brick somewhere else.
3. Open the layers of the toolbar and turn on `Colliders` and `Velocities`.
4. Press **Ctrl+K** (⌘K on a Mac), type "speed" and choose `Speed 0.25×`. Then play with the arrows and Space.

```bash
npm install @ineka/editor
```

Add the plugin after the renderer, then press **F2** or the button in the corner of your game:

```ts
import { editorPlugin } from '@ineka/editor'

engine.use(pixiPlugin({ app }))
engine.use(editorPlugin())
```

It is a tool for development: [your players do not get it](#in-production).

## Pick a tool

| You want | Use |
| --- | --- |
| To find a node, move it, change its values | Scene, and the select tool |
| To run a command by its name | The command palette, **Ctrl+K** |
| To see shapes, speeds, names | Debug layers |
| To read errors, or run some JavaScript | Console |
| To know what makes the game slow | Performance |
| To see a fast thing happen | Pause, one step, 0.1× speed |

The select tool and the debug layers need a renderer that sets `engine.context.view`, as `@ineka/pixi` does.

## Change a node

The Scene window lists the nodes, with the properties of the selected ones under them.

- **Select** with a click in the game or in the list. Drag a node in the game to move it.
- **Select several** with **Shift** in the game, **Ctrl** in the list, or a click on a group such as "Brick (42)". Values that differ show as "Mixed", and an edit goes to all of them.
- **Edit** a number by dragging its name, or with the arrow keys. You can add and remove traits too.
- **Rename** with a double-click on a row. Drag a row onto another one to make it a child.
- **Copy** the selected node, or the whole scene, as JSON that [`@ineka/scene`](./scenes) can load.

The select tool takes the clicks. Turn it off to give the mouse back to the game.

::: details Why does a value jump back after you change it?
You write in the same arrays as the systems, and the last one to write wins. A system that computes a value at each step, such as the `y` of a platform that swings, writes over yours 1/60 s later. Change what it computes from, or turn the system off in the Performance window.

- The fields under "Computed", such as `worldX`, come from other ones. Change `x`.
- A `Body` keeps its speed while you drag it. Pause the game first.
- The windows read the game 10 times per second. For a value that changes faster, slow the game to 0.1×, or run it one step at a time.
:::

::: warning Your edits are gone after a reload
The editor changes the game in memory, not your code. Once a value feels right, write it in your code.
:::

## Use the console

The console shows what the game logs and the errors that nobody catches. Its command line runs JavaScript and [your commands](#your-own-commands):

```js
engine.time.scale = 0.2
engine.get(Transform).data.x[node] = 100
addBalls(50)
```

| Name | |
| --- | --- |
| `engine` | The engine of your game |
| `node`, `nodes` | The last selected node, and all of them |
| `$_` | The last result |
| `Transform`, `Velocity`, `Player`… | The traits of your game, by their name |
| `createNode`, `destroyNode`… | Everything that `@ineka/engine` exports |

**Tab** completes, **Enter** runs the line, and the up arrow brings back the previous ones. `help` lists the commands. This line changes all the nodes that you have selected:

```js
nodes.forEach(id => engine.get(Transform).data.scaleX[id] = 2)
```

## Find what is slow

Click the frame rate in the toolbar. The Performance window shows how long the graphics card and each system take, and lets you turn a system off. Open a pass to see its heaviest models, and a long frame to see what happened in it. [Performance](./performance) tells what to do next.

## Your own commands

Add the things you do again and again while you make the game:

```ts
import { addCommand } from '@ineka/editor'

addCommand(engine, 'win', () => loadLevel(2), { description: 'Win the level' })

addCommand(engine, 'addBalls', (count = 3) => {
  for (let i = 0; i < count; i++)
    createBall(engine)
})
```

The palette shows the description, or the name written as words: "Add balls". In the console, write `win`, or `addBalls(10)`. The console prints what a command returns, and waits for a promise. A command that needs an argument opens the console with the call already started.

Commands that you add in a [scene](./scenes) or in a [plugin](./plugins) leave with it. Anywhere else, call the function that `addCommand` returns.

[Agents](./agents) and [tests](./testing) can run your commands too.

## Your own debug layers

A layer is a function that draws over the game on each frame while it is shown. It uses the coordinates of the world. This one shows how far each cannon can shoot:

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

In [3D](./three), these shapes lie on the ground. To draw higher, add a height after the color: `circle(x, y, 5, 'red', 3)`. `line` takes a second one for its end.

The color is green when you give none. If a layer throws, the console tells you and the layer stays off.

`Bounds`, `Origins` and `Names` are there in any game. The packages bring theirs: `Colliders`, `Velocities` and `Camera`.

You can add a layer at any time, also from a scene or a plugin that starts later. Remove it with `engine.debugLayers.delete('Ranges')`.

You cannot add a window of your own. To follow a number, draw it with `text` in a layer, or return it from a command.

## Names and fields

The bricks of the game above are "Node 7", "Node 8" and so on in the list. Give a `Name` to your nodes to find them, and nodes with the same name form a group:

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
| `readonly` | For what the game computes: the field goes under "Computed" |

`editor: { hidden: true }` hides a whole trait.

## Arrange the windows

Drag a window by its header, and resize it from any edge or corner. Windows stick to the page and to each other; hold **Alt** to place them freely. Double-click an edge to give a window its first size back. From the keyboard, focus the title of a window: the arrow keys move it, and resize it with **Shift**.

The editor comes back as you left it when you reload the page: the windows, the debug layers, the selected nodes, the history of the console, the speed, and the systems you turned off. It knows each game by the title of its page. If you reload with the editor closed, the game runs at its own speed with all its systems. To start again, open the command palette and choose "Reset the windows" or "Forget the settings of the editor".

## Chat

With the Vite plugin of [`@ineka/agent`](./agents), the toolbar has a chat with the coding agent of your machine. Type `@` to mention a node or a value of the running game, or attach a picture of the screen. See [The chat](./agents#the-chat).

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

The package has two versions: the editor for development, and an empty plugin for production builds. You have nothing to remove from your code. The released game contains neither the editor nor your commands.

Bundlers choose with the `development` [export condition](https://nodejs.org/api/packages.html#community-conditions-definitions). Vite and webpack set it for you. With another bundler, add it while you develop (esbuild: `--conditions=development`), or you get the empty plugin.

To keep the editor in a production build, for a test version for example, import it from `@ineka/editor/always`. Import `addCommand` from there too.
