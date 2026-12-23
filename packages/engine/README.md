# @ineka/engine

The core of [Ineka](https://github.com/ineka-dev/engine), a small game engine for the browser: nodes, traits, systems and the game loop.

```bash
npm install @ineka/engine @ineka/pixi pixi.js
```

A node is a number. Traits give it data, in arrays, and systems change this data:

```ts
import { createNode, defineSystem, defineTrait, Engine, Transform } from '@ineka/engine'
import { pixiPlugin, Shape } from '@ineka/pixi'
import { Application } from 'pixi.js'

const Spin = defineTrait({ speed: 2 }, { name: 'Spin' })

const app = new Application()
await app.init({ width: 640, height: 360 })
document.body.appendChild(app.canvas)

const engine = new Engine()
engine.use(pixiPlugin({ app }))

createNode(engine, [
  Transform({ x: 320, y: 180 }),
  Shape({ width: 90, height: 90, color: '#ff9166' }),
  Spin(),
])

engine.addSystem('step', defineSystem([Transform, Spin], (engine, delta, id, transform, spin) => {
  transform.data.rotation[id] += spin.data.speed[id] * delta
}), { name: 'spin' })

engine.run()
```

The engine does not draw and reads no key: you add a package for each feature. [Which package to install for what](https://ineka-dev.github.io/engine/guide/installation#add-packages-as-you-need-them)

[Read the guide](https://ineka-dev.github.io/engine/guide/), or [build a complete game](https://ineka-dev.github.io/engine/guide/tutorial)
