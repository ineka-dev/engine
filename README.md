<br>
<p align="center">
  <img src="https://raw.githubusercontent.com/ineka-dev/engine/main/.github/assets/banner.png" alt="Ineka">
</p>

<p align="center">
  <a href="https://ineka-dev.github.io/engine/"><strong>Explore the documentation »</strong></a>
  <br>
  <br>
  <a href="https://www.npmjs.com/package/@ineka/engine"><img alt="npm" src="https://img.shields.io/npm/v/@ineka/engine?style=for-the-badge"></a>
  <a href="https://github.com/ineka-dev/engine/actions/workflows/release.yml"><img alt="GitHub Workflow Status Release" src="https://img.shields.io/github/actions/workflow/status/ineka-dev/engine/release.yml?logo=github&style=for-the-badge"></a>
  <a href="https://github.com/ineka-dev/engine/actions/workflows/docs.yml"><img alt="GitHub Workflow Status Documentation" src="https://img.shields.io/github/actions/workflow/status/ineka-dev/engine/docs.yml?label=docs&logo=github&style=for-the-badge"></a>
  <a href="https://github.com/ineka-dev/engine/blob/main/LICENSE"><img alt="GitHub" src="https://img.shields.io/github/license/ineka-dev/engine?color=black&style=for-the-badge"></a>
  <a href="https://github.com/ineka-dev/engine/issues"><img alt="GitHub issues" src="https://img.shields.io/github/issues-raw/ineka-dev/engine?style=for-the-badge">
  </a>
  <a href="https://github.com/ineka-dev/engine/pulls"><img alt="GitHub pull requests" src="https://img.shields.io/github/issues-pr-raw/ineka-dev/engine?style=for-the-badge"></a>
  <a href="https://bundlephobia.com/package/@ineka/engine"><img alt="npm bundle size" src="https://img.shields.io/bundlephobia/min/@ineka/engine?style=for-the-badge"></a>
</p>

Ineka is a **small and customizable** game engine made as **a passion project** to learn more about game and web development.

You describe the things in your game with small pieces of data, called **traits**, and write **systems** that work on all the things that share them. An editor opens on top of the running game, and your released game does not contain it.

I prefer to warn you that this project was **made for personal use** but nothing is stopping you from using it or contributing.

## Getting started

Install the engine, and the packages that your game needs:
```bash
npm install @ineka/engine @ineka/pixi pixi.js
```

Add the editor, and the package that lets coding agents play your game. A release contains neither of them:
```bash
npm install @ineka/editor
npm install -D @ineka/agent
```

Then use a bundler like [Vite](https://vite.dev/) to run and build your game. The [installation guide](https://ineka-dev.github.io/engine/guide/installation) has a complete setup.

## Packages

Ineka, by design, ships with a very minimal set of features. The goal is to offer an ecosystem of packages to customize the engine with **features you want and need** instead of imposing them.

This concept aims to **reduce bloat** and offer **a large panel of customization options**.

| Package | What it does |
| --- | --- |
| [`@ineka/engine`](./packages/engine) | The graph, the traits, the systems and the game loop |
| [`@ineka/pixi`](./packages/pixi) | Rendering with [PixiJS](https://pixijs.com) |
| [`@ineka/three`](./packages/three) | Rendering in 3D with [three.js](https://threejs.org) |
| [`@ineka/camera`](./packages/camera) | A camera that follows, zooms and shakes |
| [`@ineka/howler`](./packages/howler) | Sound with [howler.js](https://howlerjs.com) |
| [`@ineka/keyboard`](./packages/keyboard) | Keyboard input |
| [`@ineka/gamepad`](./packages/gamepad) | Gamepad input |
| [`@ineka/pointer`](./packages/pointer) | Mouse, touch and pen input |
| [`@ineka/actions`](./packages/actions) | Named actions over any input device, that players can rebind |
| [`@ineka/assets`](./packages/assets) | Loading files by name |
| [`@ineka/collision`](./packages/collision) | Contacts, raycasts and moving against walls |
| [`@ineka/physics`](./packages/physics) | Velocity, gravity and bounces |
| [`@ineka/tween`](./packages/tween) | Animating values over time |
| [`@ineka/scene`](./packages/scene) | Levels, saves and prefabs |
| [`@ineka/editor`](./packages/editor) | An editor, debug layers and a console over the running game |
| [`@ineka/test`](./packages/test) | Playing the game from a test, without a browser |
| [`@ineka/agent`](./packages/agent) | AI agents that play the running game, and a chat in the editor |

## Contributing
Any help and contribution is welcome, feel free to submit issues and/or contribute to the project.

**Please read through the [contributing guidelines](./.github/CONTRIBUTING.md) for more details.**

## License

Copyright (c) 2021 Colin Espinas.

Ineka is distributed under the **MIT License**. See [the license](./LICENSE) for more details.
