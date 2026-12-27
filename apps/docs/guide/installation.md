---
description: Create a project with Vite, the two files of a game, and which package to install for what
---

# Installation

You need [Node.js](https://nodejs.org) 22 or newer. Create a project with [Vite](https://vite.dev), then add the engine:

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

`src/main.ts` opens a screen for the game:

```ts
// src/main.ts
import { Engine } from '@ineka/engine'
import { pixiPlugin } from '@ineka/pixi'
import { Application } from 'pixi.js'
import { setup } from './game'

const app = new Application()
await app.init({ width: 640, height: 360, backgroundColor: '#17181a', antialias: true })
document.body.appendChild(app.canvas)

const engine = new Engine()
engine.use(pixiPlugin({ app }))
await setup(engine)
engine.run()
```

`src/game.ts` holds your game:

<Example name="hello" keys="You should see this" try="change 1 + i to 8" />

The examples on this site all have this shape. Copy one into `src/game.ts`, install the packages it imports, and run it.

In `tsconfig.json`, set `noUnusedParameters` to `false`. A system receives `engine` and `delta` even when it uses neither, and Vite's template refuses to build that.

## Run it

```bash
npm run dev
```

Open the address that Vite prints. Change a speed in `src/game.ts`, save, and look at the squares.

::: tip An empty screen?
Open the browser console (F12). Ineka prints an error for each system that fails, and keeps the game running.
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

Press <kbd>F2</kbd> in the game to open [the editor](./editor). A release build leaves it out.

::: details How does the editor stay out of the release?
`@ineka/editor` has two entry points. Vite asks for the `development` one while you work and gets the editor. `vite build` gets an empty plugin.

To ship the editor to your testers, import `@ineka/editor/always`. With another bundler, add the `development` condition to its configuration, or <kbd>F2</kbd> does nothing.
:::

## Let a coding agent play

`@ineka/agent` lets Claude Code, Codex, Cursor and other agents look at your running game and press its keys.

```bash
npm install -D @ineka/agent
npx ineka init
```

```ts
// vite.config.ts
import { inekaAgent } from '@ineka/agent'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [inekaAgent()] })
```

[AI agents](./agents) lists what they can do.

## Pick your packages

| You need | Install |
| --- | --- |
| Keys, gamepads, mouse and touch | [`@ineka/keyboard`, `@ineka/gamepad`, `@ineka/pointer`](./input) |
| Actions that players can rebind | [`@ineka/actions`](./input#actions) |
| To know what touches what | [`@ineka/collision`](./collision) |
| Gravity, bounces and pushes | [`@ineka/physics`](./physics), with `@ineka/collision` |
| A world bigger than the screen | [`@ineka/camera`](./camera) |
| Levels, saves and prefabs | [`@ineka/scene`](./scenes) |
| Values that change over time | [`@ineka/tween`](./tween) |
| Images and sounds, loaded by name | [`@ineka/assets`](./assets) |
| Sound | [`@ineka/howler` and `howler`](./audio) |
| 3D, in place of `@ineka/pixi` | [`@ineka/three` and `three`](./three) |
| Tests | [`@ineka/test`](./testing) |
