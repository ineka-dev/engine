<p align="center">
  <img src="https://raw.githubusercontent.com/ineka-dev/engine/main/.github/assets/banner.png" alt="Ineka">
</p>

<p align="center">
  <a href="https://ineka-dev.github.io/engine/"><strong>Documentation</strong></a>
  ·
  <a href="https://ineka-dev.github.io/engine/playground"><strong>Playground</strong></a>
  ·
  <a href="https://www.npmjs.com/package/@ineka/engine"><strong>npm</strong></a>
</p>

Ineka is a small 2D game engine for TypeScript. You write your game in code, run it in the browser, and edit it while it runs.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ineka-dev/engine/main/.github/assets/editor-dark.webp">
    <img src="https://raw.githubusercontent.com/ineka-dev/engine/main/.github/assets/editor-light.webp" alt="A Breakout made with Ineka, with a brick selected in the editor">
  </picture>
</p>

## Example

```ts
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'

const Spin = defineTrait({ speed: 2 }, { name: 'Spin' })

createNode(engine, [
  Transform({ x: 320, y: 180 }),
  Shape({ width: 90, height: 90, color: '#2b90ff' }),
  Spin(),
])

engine.addSystem('fixed-step', defineSystem([Transform, Spin], (engine, delta, id, transform, spin) => {
  transform.data.rotation[id] += spin.data.speed[id] * delta
}), { name: 'spin' })
```

A node has traits, which hold its data. A system runs for the nodes that have the traits it asks for.

## Install

```bash
npm install @ineka/engine @ineka/pixi pixi.js
```

The [installation guide](https://ineka-dev.github.io/engine/guide/installation) has a complete setup with Vite. Then [build your first game](https://ineka-dev.github.io/engine/guide/tutorial).

## Packages

Install the ones that your game needs. Sizes are compressed.

| Package | | Size |
| --- | --- | --- |
| [`@ineka/engine`](./packages/engine) | Nodes, traits, systems and the game loop | 9.8 kB |
| [`@ineka/pixi`](./packages/pixi) | Shapes, sprites, texts and animations, with PixiJS | 5.1 kB |
| [`@ineka/three`](./packages/three) | Models and thousands of copies in 3D, with three.js | 11.4 kB |
| [`@ineka/collision`](./packages/collision) | What touches what, rays, and characters that slide along walls | 15.0 kB |
| [`@ineka/scene`](./packages/scene) | Levels, prefabs and saved games | 4.2 kB |
| [`@ineka/physics`](./packages/physics) | Speed, gravity, pushes and bounces | 3.7 kB |
| [`@ineka/tween`](./packages/tween) | Any number, animated over time | 3.1 kB |
| [`@ineka/actions`](./packages/actions) | Jump instead of Space, on keys that players can change | 2.5 kB |
| [`@ineka/pointer`](./packages/pointer) | Mouse, touch and pens | 2.4 kB |
| [`@ineka/assets`](./packages/assets) | Images and sounds, loaded by name | 2.3 kB |
| [`@ineka/gamepad`](./packages/gamepad) | Controllers, sticks and rumble | 1.8 kB |
| [`@ineka/camera`](./packages/camera) | Follow, zoom and shake | 1.7 kB |
| [`@ineka/keyboard`](./packages/keyboard) | Keys, on any layout | 1.6 kB |
| [`@ineka/howler`](./packages/howler) | Sounds and music, with howler | 4.0 kB |
| [`@ineka/editor`](./packages/editor) | The editor over the running game, commands and debug layers | dev only |
| [`@ineka/test`](./packages/test) | Tests that play the game without a browser | dev only |
| [`@ineka/agent`](./packages/agent) | Tools for coding agents: MCP server, command line and chat | dev only |

## Status

I made this engine for my own games, to learn about game and web development. You are welcome to use it. Names and options can change between versions, so pin the one you use.

## Contributing

Issues and pull requests are welcome. Read the [contributing guide](./.github/CONTRIBUTING.md) first.

## License

[MIT](./LICENSE), copyright (c) 2021 Colin Espinas.
