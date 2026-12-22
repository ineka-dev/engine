---
description: Select and change nodes in the running game, console, your own commands and debug layers
---

# Editor

`@ineka/editor` opens over your running game. You select nodes, change their values, slow time down and run your own cheats, while the game goes on.

<Example name="editor-pegs" code="false" keys="Press the wrench, or click the game and press F2" />

Try it in this game. The last button under it opens a tab of its own, where the windows have more room.

1. Click the blue tap at the top. Its properties open: scroll down to `Tap`, and drag the slider of `perSecond` to 20.
2. Drag a peg somewhere else. The balls hit it at its new place.
3. Press **Ctrl+K** (⌘K on a Mac), type "spawn" and press **Enter**.
4. In the layers of the toolbar, turn on `Colliders` and `Heights`.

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

A small toolbar opens over the game, and nothing else. Each tool is a window that you open when you need it.

| You want | Use |
| --- | --- |
| To find a node, move it, change its values | Scene, and the select tool |
| To run a cheat, or anything else by its name | The command palette, **Ctrl+K** |
| To see shapes, speeds, names | Debug layers |
| To read errors, or run some JavaScript | Console |
| To know what makes the game slow | Performance |
| To see a fast thing happen | Pause, one step, 0.1× speed |

The select tool and the debug layers need a renderer that sets `engine.context.view`, as `@ineka/pixi` does.

## Change a node

The Scene window lists the nodes, with the properties of the selected ones under them. Point at a row to see its node in the game, and at a node in the game to see its row.

- **Select** with a click in the game or in the list. Drag a node in the game to move it.
- **Select several** with **Shift** in the game, **Ctrl** in the list, or a click on a group such as "Brick (42)". Values that differ show as "Mixed", and an edit goes to all of them.
- **Edit** a number by dragging its name, or with the arrow keys. You can add and remove traits too.
- **Rename** with a double-click on a row. Drag a row onto another one to make it a child.
- **Copy** the selected node, or the whole scene, as JSON that [`@ineka/scene`](./scenes) can load.

The select tool takes the clicks. Turn it off to give the mouse back to the game.

::: warning Your edits are gone after a reload
The editor changes the game in memory, not your code. Once a value feels right, write it in your code.
:::

## Use the console

The console shows what the game logs and the errors that nobody catches. While it is closed, warnings and errors appear over the game for a moment.

Its command line runs JavaScript and [your commands](#your-own-commands):

```js
engine.time.scale = 0.2
engine.get(Transform).data.x[node] = 100
spawnBalls(50)
```

| Name | |
| --- | --- |
| `engine` | The engine of your game |
| `node`, `nodes` | The last selected node, and all of them |
| `$_` | The last result |
| `Transform`, `Velocity`, `Player`… | The traits of your game, by their name |
| `createNode`, `destroyNode`… | Everything that `@ineka/engine` exports |

**Tab** completes, **Enter** runs the line, and the up arrow brings back the previous ones. `help` lists the commands.

## Find what is slow

Click the frame rate in the toolbar. The Performance window shows how long frames take, and the time of each system. Turn a system off to see what it costs, or to find the one that causes a bug.

## Your own commands

Add the things you do again and again while you make the game:

```ts
import { addCommand } from '@ineka/editor'

addCommand(engine, 'win', () => loadLevel(2), { description: 'Win the level' })

addCommand(engine, 'spawnBalls', (count = 20) => {
  for (let i = 0; i < count; i++)
    spawnBall(engine)
})
```

Each command is then in two places:

- In the palette, by its description, or by its name written as words: "Spawn balls". `group` puts it under another title than "Game".
- In the console, with suggestions: `win`, or `spawnBalls(3)`.

A command that needs an argument, such as `(level: number) => …`, cannot run from the palette. The palette then opens the console with the call already started and a reminder of the arguments. The console prints what a command returns, and waits for a promise.

Commands that you add in a [scene](./scenes) or in a [plugin](./plugins) leave with it. Anywhere else, call the function that `addCommand` returns.

Agents and tests can run them too: see [AI agents](./agents) and [Testing](./testing).

## Your own debug layers

A layer is a function that draws over the game on each frame while it is shown. It uses the coordinates of the world. The `Heights` layer of the game above is this one:

```ts
engine.debugLayers.set('Heights', ({ engine, text }) => {
  const balls = engine.query(Transform, Ball)
  const { worldX, worldY } = balls.traits[0].data
  for (let i = 0; i < balls.activeNodeCount; i++) {
    const id = balls.activeNodes[i]
    text(worldX[id], worldY[id], `${Math.round(360 - worldY[id])} px`)
  }
})
```

| Function | Draws |
| --- | --- |
| `line(x1, y1, x2, y2, color)` | A line |
| `rect(x, y, width, height, color)` | A rectangle, from its center |
| `circle(x, y, radius, color)` | A circle |
| `text(x, y, text, color)` | A label under the point |

The color is green when you give none. If a layer throws, the console tells you and the layer stays off.

`Bounds`, `Origins` and `Names` are there in any game. The packages bring theirs: `Colliders`, `Velocities` and `Camera`. For the layers of your own game, you can also use the `layers` option of `editorPlugin`.

::: tip A layer is missing?
The editor reads the list of layers when it opens. If you add one after that, press **F2** twice.
:::

You cannot add a window of your own. To follow a number, draw it with `text` in a layer, or return it from a command.

## Names and fields

Name your nodes and your traits to find them in the editor, and describe how to edit a field:

```ts
const Tap = defineTrait({ perSecond: 3, wait: 0 }, {
  name: 'Tap',
  editor: {
    fields: {
      perSecond: { type: 'slider', min: 0, max: 20, step: 1 },
      wait: { readonly: true },
    },
  },
})

createNode(engine, [Name({ value: 'Tap' }), Transform({ x: 320, y: 20 }), Tap()])
```

| Hint | |
| --- | --- |
| `min`, `max` | The editor keeps the number between them |
| `step` | How much an arrow key, or a drag of one pixel, changes the number |
| `type: 'slider'` | A slider, with `min` and `max` |
| `readonly` | For what the game computes: the field goes under "Computed" |

`editor: { hidden: true }` hides a whole trait.

## Arrange the windows

Drag a window by its header, and resize it from any edge or corner. Windows stick to the page and to each other with the same gap; hold **Alt** to place them where you want. Double-click an edge to give a window its first size back. When the page gets smaller, windows make room for each other, and take it back afterwards.

From the keyboard, focus the title of a window: the arrow keys move it, and resize it with **Shift**.

## What is remembered

Reload the page, and the editor comes back as you left it:

- For all your games: the windows, the select tool and the filter of the console.
- For each game, by the title of its page: the debug layers, the selected nodes, the open groups, the history of the console, the speed, and the systems you turned off. The console tells you when systems are still off.

If you reload with the editor closed, the game runs at its own speed with all its systems. To start again, open the command palette and choose "Reset the windows" or "Forget the settings of the editor".

## Chat

With the Vite plugin of [`@ineka/agent`](./agents), the toolbar has a chat with the coding agent of your machine. Type `@` to mention a node or a value of the running game, choose a node in the game with the target button, or attach a picture of the screen. The nodes, traits, values and errors of the other windows have a button to ask about them.

## Options

```ts
editorPlugin({
  open: true, // Start open the first time.
  hotkey: 'F4',
  paletteHotkey: 'p', // Ctrl+P or ⌘P. Set it to false for no shortcut.
  layers: { Heights: drawHeights }, // More debug layers.
  commands: { level }, // More values for the console.
})
```

## In production

The package has two versions: the editor, and an empty plugin. Bundlers pick the first one in development and the second one in production builds, through the `development` [export condition](https://nodejs.org/api/packages.html#community-conditions-definitions). You have nothing to remove from your code, and the released game contains no part of the editor. `addCommand` does nothing there and bundlers remove the code of your commands, so players do not find your cheats.

Vite and webpack set this condition for you. With another bundler, add `development` to its conditions while you develop (esbuild: `--conditions=development`). If you forget it, you get the empty plugin.

To keep the editor in a production build, for a test version for example, import it from `@ineka/editor/always`. Import `addCommand` from there too, as the game of this page does.

A closed editor measures nothing in development. It keeps the last 500 messages of the console, and that is all.
