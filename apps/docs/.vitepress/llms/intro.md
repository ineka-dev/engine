# Ineka

> A small game engine for the browser, in TypeScript. It draws in 2D with PixiJS, or in 3D with three.js. Nodes are numbers, traits hold their data in arrays, and systems change this data. You install one npm package for each feature. The editor opens inside the running game.

Ineka is young, and code that you remember may be for an older version. Read the page about a package before you use it.

::: warning These packages are not on npm yet
`@ineka/engine` 2.3.0 on npm is an older engine with another API. Until the release, clone https://github.com/ineka-dev/engine, run `pnpm install` and `pnpm build`, and start from `apps/example`.
:::

### A game in two files

`src/main.ts` opens the screen. It is the same in all the examples:

```ts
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

`src/game.ts` holds the game:

<Example name="hello" />

### Mistakes that give no error

- `transform.data.x[id]` is the value of one node: there is no node object and no `update()` method.
- Put gameplay in the `fixed-step` phase, which runs 60 times per second. The rate of `step` depends on the screen.
- Give each system a `name`, and an order: `before: 'collision'` for what moves nodes, `after: 'physics'` for what reacts to contacts and destroys nodes.
- Install the plugin of each package that has one, or its traits do nothing: `Body` needs `physicsPlugin`, and `Collider` needs `collisionPlugin`.
- `Transform` is the center of a shape and of a collider, and `y` goes down.
- Booleans are `0` and `1` in the arrays of a trait. Write `isOpen[id] = 1` and `if (isOpen[id])`: TypeScript refuses `isOpen[id] = true`.
- Loop up to `query.activeNodeCount`. The array `query.activeNodes` is longer than the list.
- `query.activeNodeCount` changes when the current system ends. To know if the last enemy is gone, ask in a system that runs later.
- `isKeyPressed` is true for one step, and `isKeyDown` as long as the player holds the key.
- Call `engine.snap(node)` after a teleport, or the node slides across the screen.

### In a project with a running game

`npm install -D @ineka/agent` and `npx ineka init` give you an MCP server that reads and plays the running game, and these guides for the installed version. See [AI agents](./guide/agents).
