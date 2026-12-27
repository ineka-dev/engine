# @ineka/pixi

Draws the nodes of an [Ineka](https://github.com/ineka-dev/engine) game with [PixiJS](https://pixijs.com) v8.

```bash
npm install @ineka/pixi pixi.js
```

```ts
import { addChild, createNode, Engine, Transform } from '@ineka/engine'
import { Display, pixiPlugin, Shape, Sprite, Text } from '@ineka/pixi'
import * as PIXI from 'pixi.js'

const app = new PIXI.Application()
await app.init({ width: 800, height: 600 })
document.body.appendChild(app.canvas)
await PIXI.Assets.load('hero.png')

const engine = new Engine()
engine.use(pixiPlugin({ app, fitTo: window }))

const hero = createNode(engine, [Transform({ x: 400, y: 300 }), Sprite({ texture: 'hero.png' })])
const shadow = createNode(engine, [Transform({ y: 30 }), Shape({ kind: 'circle', width: 40, height: 12, color: '#00000060' }), Display({ z: -1 })])
addChild(engine, hero, shadow)

const score = createNode(engine, [Transform({ x: 16, y: 16 }), Text({ text: '0', anchorX: 0, anchorY: 0 }), Display({ fixed: true })])

engine.run()
engine.get(Text).data.text[score] = '10'
```

## Traits

Change a field, and the drawing follows.

- `Sprite`: an image, by the name of its texture. It appears once the texture is loaded.
- `SpriteAnimation`: plays the frames of a spritesheet in the `Sprite` of the node.
- `Shape`: a rectangle or a circle.
- `Text`: a score or a label.
- `Display`: the order (`z`), `alpha` and `visible` of a node and its children, and `fixed` to keep them on screen.
- `Render`: any PixiJS object of your own. `sprite(texture)` and `graphics(g => ...)` are shortcuts for it. It is not saved in scene files.

`getContainer(engine, node)` gives the PixiJS container of a node, for filters, masks and blend modes.

## Options

- `app`: the PixiJS application, after its `init`.
- `fitTo`: the window or an element. The canvas takes the room it can and keeps its proportions. Your code still counts the same pixels.

`textureLoader` loads images for `@ineka/assets`, and `spritesheetLoader` the JSON file of a spritesheet. `engine.context.pixi` holds the `app`, and the `world` and `overlay` containers for PixiJS objects that are not nodes.

[Read the guide](https://ineka-dev.github.io/engine/guide/rendering)
