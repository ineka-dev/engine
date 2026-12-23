# @ineka/editor

An editor, debug layers and a console that open over a running [Ineka](https://github.com/ineka-dev/engine) game. Your released game contains none of it.

```bash
npm install @ineka/editor
```

Add the plugin after the renderer, then press **F2** or the button in the corner of the game:

```ts
import { editorPlugin } from '@ineka/editor'

engine.use(pixiPlugin({ app }))
engine.use(editorPlugin())
```

- **Scene**: the nodes of the game and their values. Select a node with a click in the game, drag it, change its numbers while the game runs.
- **Debug layers**: colliders, speeds, names and layers of your own, drawn over the game.
- **Console**: logs, errors, and a command line with auto-complete.
- **Command palette**: **Ctrl+K** (⌘K on a Mac) finds commands and nodes by their name.
- **Performance**: the time of the graphics card and of each system, what each pass draws, and what happened in the longest frames.
- **Time**: pause, one step, slow motion.

Add the things you do again and again as commands:

```ts
import { addCommand } from '@ineka/editor'

addCommand(engine, 'win', () => loadLevel(2), { description: 'Win the level' })
```

[Read the guide](https://ineka-dev.github.io/engine/guide/editor)

## In production

The package has two versions: the editor, and an empty plugin. Vite and webpack take the first one in development and the second one in a build. With another bundler, add the `development` [export condition](https://nodejs.org/api/packages.html#community-conditions-definitions) while you develop (esbuild: `--conditions=development`), or you get the empty plugin.

To keep the editor in a build, for your testers for example, import it from `@ineka/editor/always`.

## Licenses

The editor is built with [fndn/ui](https://github.com/ColinEspinas/fndn-ui). The licenses of the libraries it contains are in `dist/licenses.md`. The Inter and JetBrains Mono fonts are under the [SIL Open Font License 1.1](https://openfontlicense.org).
