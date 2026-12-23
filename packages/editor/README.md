# @ineka/editor

An editor, debug layers and a console that open over a running [Ineka](https://github.com/ineka-dev/engine) game.

```bash
npm install @ineka/editor
```

Add the plugin after the renderer, then press **F2** or the button in the corner:

```ts
import { editorPlugin } from '@ineka/editor'

engine.use(pixiPlugin({ app }))
engine.use(editorPlugin())
```

A small toolbar opens over the game, and nothing else. Each tool is a window that you open when you need it: drag it by its header, resize it from any edge or corner.

Windows stick to the page and to each other with the same gap; hold **Alt** to place them freely. Double-click an edge to give a window its first size back. When the page gets smaller, windows make room for each other, and take it back afterwards. From the keyboard, focus the title of a window: the arrow keys move it, and resize it with **Shift**.

## What is remembered

Reloading the page brings the editor back as you left it:

- The windows, the select tool and the filter of the console, for all your games.
- For each game, by the title of its page: the debug layers, the selected nodes, the open groups, the history of the console, the speed, and the systems you turned off. The console tells you when systems are still off.

If you reload with the editor closed, the game runs at its own speed with all its systems. To start again, open the command palette and choose "Reset the windows" or "Forget the settings of the editor".

## Tools

- **Scene**: the nodes of the game, and right under them the properties of the selected ones. Point at a row to find it in the game, and at a node in the game to find its row. Double-click a row to rename it, drag it onto another to move it there. The copy button gives the selected node, or the whole scene, as JSON that [`@ineka/scene`](../scene) can load.
- **Select tool**: click a node in the game to select it, drag it to move it. Turn it off to give the mouse back to the game.
- **Several nodes**: Shift-click in the game, Ctrl-click in the list, or click a group such as "Brick (42)". What differs shows as "Mixed", and an edit goes to all of them.
- **Properties**: edit values while the game runs, add or remove traits. Drag the name of a number to change it, or use the arrow keys.
- **Debug layers**: bounds, origins, names and velocities drawn over the game, and [your own](#your-own-debug-layers).
- **Command palette**: press **Ctrl+K** (⌘K on a Mac), even while the editor is closed, to find [your commands](#your-own-commands), the actions of the editor, and nodes by their name.
- **Console**: what the game logs, its errors, and a command line that runs [your commands](#your-own-commands) and JavaScript. It knows `engine`, `node` and `nodes` (what is selected), `$_` (the last result), the traits of your game and everything exported by `@ineka/engine`. Suggestions show as you type: **Tab** completes, **Enter** runs the line, and the up arrow brings back the previous ones. `help` lists the commands. While it is closed, warnings and errors show for a moment over the game.
- **Performance**: the time taken by frames, by the graphics card and by each system, behind the frame rate of the toolbar. Open a pass to see what it draws and its heaviest models, and one of the longest frames to see what happened in it. Turn a system off to see what it costs.
- **Time**: pause, advance by one step, slow down or speed up.

The select tool and the debug layers need a renderer that sets `engine.context.view`, as `@ineka/pixi` does.

## In production

The package has two versions: the editor, and an empty plugin. Bundlers pick the first one in development and the second one in production builds, through the `development` [export condition](https://nodejs.org/api/packages.html#community-conditions-definitions). There is nothing to remove from your code: no part of the editor is in the released game.

Vite and webpack set this condition by themselves. With another bundler, add `development` to its conditions while you develop (esbuild: `--conditions=development`). Without it you get the empty plugin, never the opposite.

To keep the editor in a production build, for a test version for example, import it from `@ineka/editor/always`.

In development, a closed editor measures nothing: it only keeps the last messages of the console.

## Options

```ts
editorPlugin({
  open: true, // Start open the first time.
  hotkey: 'F4',
  paletteHotkey: 'p', // Ctrl+P or ⌘P. Set it to false for no shortcut.
  commands: { level }, // More values for the console.
})
```

## Your own commands

Add the things you do again and again while you make the game:

```ts
import { addCommand } from '@ineka/editor'

addCommand(engine, 'win', () => loadLevel(2), { description: 'Win the level' })

addCommand(engine, 'spawnBall', (count = 1) => {
  for (let i = 0; i < count; i++)
    spawnPrefab(engine, Ball)
})
```

Each command is then in two places:

- In the palette, by its description, or by its name written as words: "Spawn ball".
- In the console, with suggestions: `win`, or `spawnBall(3)`.

When a command cannot run without arguments, the palette opens the console with the call already started, and a reminder of the arguments. What a command returns is written in the console, and a promise is waited for.

Commands added in a [scene](../scene) or in a plugin are removed with it. Anywhere else, call the function that `addCommand` returns.

In production builds `addCommand` does nothing, and bundlers remove the code of your commands: players will not find your cheats. If you import the editor from `@ineka/editor/always`, import `addCommand` from there too.

## Your own debug layers

A layer is a function called on each frame while it is shown. It draws in world coordinates:

```ts
editorPlugin({
  layers: {
    Colliders: ({ engine, rect }) => {
      const query = engine.query(Transform, Collider)
      const [transform, collider] = query.traits
      for (let i = 0; i < query.activeNodeCount; i++) {
        const id = query.activeNodes[i]
        rect(transform.data.worldX[id], transform.data.worldY[id], collider.data.width[id], collider.data.height[id])
      }
    },
  },
})
```

In 3D, shapes lie on the ground. A height after the color draws them above it: `circle(x, y, 5, 'red', 3)`.

## Names and fields

Name your nodes and traits to find them in the editor, and describe how a field is edited:

```ts
const player = createNode(engine, [Name({ value: 'Player' }), Transform()])

export const Health = defineTrait({ value: 100 }, {
  name: 'Health',
  editor: { fields: { value: { type: 'slider', min: 0, max: 100, step: 1 } } },
})
```

## Licenses

The editor is built with [fndn/ui](https://github.com/ColinEspinas/fndn-ui). The licenses of the libraries it contains are in `dist/licenses.md`. The Inter and JetBrains Mono fonts are under the [SIL Open Font License 1.1](https://openfontlicense.org).
