# Installation

Ineka Engine is designed to be modular and minimal. You can install only the packages you need for your game.

## Prerequisites

- [Node.js](https://nodejs.org/) (v18 or newer)
- A package manager like npm, pnpm, or yarn.

## Quick Start (Vite)

The easiest way to get started with Ineka Engine is to create a new project using Vite with TypeScript:

```bash
npm create vite@latest my-ineka-game -- --template vanilla-ts
cd my-ineka-game
npm install
```

## Installing the Core Engine

Install the core engine package. This provides the ECS data structures, Traits, and Systems.

```bash
npm install @ineka/engine
```

## Installing Plugins

Ineka Engine is headless by default. To render graphics or play audio, you'll want to install our official plugins:

### Graphics & Rendering (PixiJS)

If you are building a 2D game, the official PixiJS plugin connects Ineka's `Transform` traits directly to a high-performance WebGL/WebGPU renderer.

```bash
npm install @ineka/pixi pixi.js
```

### Audio (Howler)

For spatial and regular audio:

```bash
npm install @ineka/howler howler
```

### Input

Install the devices your game uses, and [actions](./input) to give them one name ("jump") and let players change the keys:

```bash
npm install @ineka/keyboard @ineka/gamepad @ineka/pointer @ineka/actions
```

### Gameplay

Each one works without the others, except physics, which needs collision:

```bash
npm install @ineka/collision @ineka/physics # Contacts, gravity and bounces
npm install @ineka/camera                   # Follow, zoom, shake
npm install @ineka/tween                    # Animate any number
npm install @ineka/scene                    # Levels, saves and prefabs
npm install @ineka/assets                   # Load files by name
```

### Editor

To inspect and debug your game while it runs, see [Editor](./editor):

```bash
npm install @ineka/editor
npm install -D @ineka/test @ineka/agent     # Tests, and AI agents
```

## Basic Setup Example

After installing the packages, you can set up your entry file (e.g. `src/main.ts`) like this:

```typescript
import { Engine } from '@ineka/engine'
import { howlerPlugin } from '@ineka/howler'
import { keyboardPlugin } from '@ineka/keyboard'
import { pixiPlugin } from '@ineka/pixi'
import * as PIXI from 'pixi.js'

async function main() {
  // Initialize PixiJS
  const app = new PIXI.Application()
  await app.init({ width: 800, height: 600, backgroundColor: 0x1099BB })
  document.body.appendChild(app.canvas)

  // Initialize Ineka
  const engine = new Engine({ container: 'body' })

  // Use Plugins
  engine.use(pixiPlugin({ app }))
  engine.use(howlerPlugin())
  engine.use(keyboardPlugin())

  // Start the Game Loop
  engine.run()
}

main()
```

That's it! You are now ready to start building. Check out the [Tutorial](./tutorial) to learn how to create your first traits and systems.
