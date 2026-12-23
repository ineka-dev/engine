---
description: Create a project with Vite, the two files of a game, and which package to install for what
---

# Installation

You need [Node.js](https://nodejs.org) 22 or newer and a code editor. At the end of this page, an orange square turns in your browser.

::: warning These packages are not on npm yet
npm has an old `@ineka/engine` (2.3.0) that does not match this site. Until the release, take the packages from the repository, next to the folder of your game:

```bash
git clone https://github.com/ineka-dev/engine ineka
cd ineka
pnpm install
pnpm snapshot ../my-game engine pixi editor
```

Then run `npm install` in your game. On this site, wherever you read `npm install @ineka/tween`, run `pnpm snapshot ../my-game tween`. Without a name, it updates the packages that your game has. The files are in `vendor/ineka`: commit them with your game.
:::

## Create the project

[Vite](https://vite.dev) serves your game and reloads it when you save a file.

::: code-group
```bash [npm]
npm create vite@latest my-game -- --template vanilla-ts
cd my-game
npm install @ineka/engine @ineka/pixi pixi.js
```
```bash [pnpm]
pnpm create vite my-game --template vanilla-ts
cd my-game
pnpm add @ineka/engine @ineka/pixi pixi.js
```
:::

## Write two files

Replace `src/main.ts`. This file opens a screen for the game:

```ts
// src/main.ts
import { Engine } from '@ineka/engine'
import { pixiPlugin } from '@ineka/pixi'
import { Application } from 'pixi.js'
import { setup } from './game'

const app = new Application()
await app.init({ width: 640, height: 360, backgroundColor: '#1c1f2b', antialias: true })
document.body.appendChild(app.canvas)

const engine = new Engine()
engine.use(pixiPlugin({ app }))
await setup(engine)
engine.run()
```

To fill the window, write `pixiPlugin({ app, fitTo: window })`. The canvas grows, and your game still counts 640 by 360 pixels.

Your game goes in `src/game.ts`:

<Example name="hello" keys="This is what you should see" try="set speed to 8" />

The examples on this site all have this shape. Copy one into `src/game.ts`, install the packages that it imports, and it runs.

Then open `tsconfig.json` and set `noUnusedParameters` to `false`. A system receives `engine` and `delta` even when it does not need them, and the template of Vite refuses to build that.

## Run it

```bash
npm run dev
```

Open the address that Vite prints. Then change `speed: 2` to `speed: 8`, save, and look at the square.

::: tip You see nothing?
Open the console of the browser (F12). Ineka prints an error once for each system that fails and keeps the game running, so an empty screen often has an explanation there.
:::

## Add the editor

```bash
npm install @ineka/editor
```

Add it to `src/main.ts`, before `setup`:

```ts
import { editorPlugin } from '@ineka/editor'

engine.use(editorPlugin())
```

Press <kbd>F2</kbd> in the game to open it. When you build for release, your bundler picks an empty version of this package. [The editor guide](./editor) shows what it can do.

::: details How does the editor stay out of the release?
The [`package.json`](https://github.com/ineka-dev/engine/blob/main/packages/editor/package.json) of `@ineka/editor` has two entry points:

```json
{
  "development": "./dist/index.js",
  "default": "./dist/stub.js"
}
```

Vite asks for the `development` condition while you work, and gets the editor. `vite build` does not, and gets `stub.js`, where `editorPlugin` installs nothing.

Import `@ineka/editor/always` to ship the editor, for example in a build for your testers. With another bundler, add the `development` condition to its configuration. Without it, <kbd>F2</kbd> does nothing.
:::

## Let a coding agent play the game

Do you write your game with Claude Code, Codex, Cursor or another agent? `@ineka/agent` lets it look at the running game, hold its keys and measure its speed.

```bash
npm install -D @ineka/agent
```

Create `vite.config.ts`:

```ts
// vite.config.ts
import { inekaAgent } from '@ineka/agent'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [inekaAgent()] })
```

Then write the files that agents read, `AGENTS.md` and a few skills:

```bash
npx ineka init
```

A build contains nothing of it. [The guide about agents](./agents) has the list of tools.

## Add packages as you need them

| You need | Install |
| --- | --- |
| Keys, gamepads, mouse and touch | [`@ineka/keyboard`, `@ineka/gamepad`, `@ineka/pointer`](./input) |
| Named actions that players can change | [`@ineka/actions`](./input#actions) |
| To know what touches what | [`@ineka/collision`](./collision) |
| Gravity, bounces and pushes | [`@ineka/physics`](./physics), with `@ineka/collision` |
| A world bigger than the screen | [`@ineka/camera`](./camera) |
| Levels, saves and prefabs | [`@ineka/scene`](./scenes) |
| Movement over time | [`@ineka/tween`](./tween) |
| Images and sounds, loaded by name | [`@ineka/assets`](./assets) |
| Sound | [`@ineka/howler` and `howler`](./audio) |
| 3D, in place of `@ineka/pixi` | [`@ineka/three` and `three`](./three) |
| Tests | [`@ineka/test`](./testing), as a dev dependency |

Next: [build a complete game](./tutorial).
