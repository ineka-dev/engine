# Rendering

`@ineka/pixi` draws your nodes with [PixiJS](https://pixijs.com) v8. You describe what to draw with traits, and the plugin creates and updates the PixiJS objects.

```bash
npm install @ineka/pixi pixi.js
```

```ts
import { createNode, Engine, Transform } from '@ineka/engine'
import { pixiPlugin, Shape } from '@ineka/pixi'
import * as PIXI from 'pixi.js'

const app = new PIXI.Application()
await app.init({ width: 800, height: 600, backgroundColor: '#1099bb' })
document.body.appendChild(app.canvas)

const engine = new Engine()
engine.use(pixiPlugin({ app }))

createNode(engine, [
  Transform({ x: 400, y: 570 }),
  Shape({ width: 100, height: 20, color: 'orange', cornerRadius: 6 }),
])
engine.run()
```

The position, rotation and scale come from `Transform`, and the children of a node move with it.

---

## 1. Shapes, Texts and Images

```ts
import { Shape, Sprite, Text } from '@ineka/pixi'

const button = createNode(engine, [
  Transform({ x: 400, y: 300 }),
  Shape({ width: 200, height: 60, color: '#ff8800', outlineWidth: 3, outlineColor: 'white' }),
  Text({ text: 'Play', size: 28 }),
])
const hero = createNode(engine, [Transform(), Sprite({ texture: 'hero.png' })])
```

A node can have several of them. The shape is drawn first, then the image, then the text.

They are all centered on their node. `anchorX` and `anchorY` change that: `0` is the left or the top, `1` is the right or the bottom.

To change what is drawn, change the data. Nothing is drawn again as long as it stays the same:

```ts
engine.get(Text).data.text[button] = 'Again'
engine.get(Sprite).data.flipX[hero] = 1 // Looks the other way
```

These traits only hold numbers and strings, so [scenes](./scenes) can save them.

### Loading textures

`Sprite` finds its texture by name. It looks in [`@ineka/assets`](./assets) first:

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { textureLoader } from '@ineka/pixi'

engine.use(assetsPlugin({ loaders: [textureLoader] }))
await loadAssets(engine, { hero: 'images/hero.png' })

createNode(engine, [Transform(), Sprite({ texture: 'hero' })])
```

Then in what PixiJS has loaded, by URL, alias or name of a frame in a spritesheet:

```ts
await PIXI.Assets.load('images/hero.png')

createNode(engine, [Transform(), Sprite({ texture: 'images/hero.png' })])
```

The plugin does not load anything by itself. A sprite whose texture is not loaded yet is not drawn: you get one warning in the console, and it appears once the texture is there.

---

## 2. Animations

`SpriteAnimation` plays the frames of a spritesheet: a JSON file with its image, as made by TexturePacker and other tools.

```ts
import { SpriteAnimation } from '@ineka/pixi'

await loadAssets(engine, { heroSheet: 'images/hero.json' })

const hero = createNode(engine, [
  Transform({ x: 100 }),
  SpriteAnimation({ sheet: 'heroSheet', animation: 'run', fps: 12 }),
])
```

`animation` is one of the `animations` of the file. Leave it empty to play all the frames.

The images are shown by a `Sprite`, which is added for you. Add it yourself to set its anchor or its tint.

```ts
const { data } = engine.get(SpriteAnimation)

data.animation[hero] = 'jump' // Starts from its first frame
data.loop[hero] = 0
if (data.finished[hero]) {
  // The jump is over. Its last frame stays on screen.
}
data.frame[hero] = 0 // Plays it again
```

Animations stop while the engine is paused.

---

## 3. What Is Drawn on Top

A child is drawn over its parent, and a new node over the older ones. `Display` changes this order with `z`: what is higher is drawn over what is lower.

```ts
import { Display } from '@ineka/pixi'

createNode(engine, [Transform(), Sprite({ texture: 'cloud' }), Display({ z: 10 })])
```

`z` only orders the children of the same node, so a node and its children stay together. A parent that draws nothing and has no `Display` does not count: its children are ordered with the nodes around it. To make layers, group nodes under a `Display`:

```ts
const background = createNode(engine, [Display({ z: -10 })])
const actors = createNode(engine, [Display()])
addChild(engine, actors, hero)
```

A child with a negative `z` is drawn behind its parent, which is handy for a shadow.

`Display` also has `alpha` and `visible`. They apply to the node with all its children:

```ts
engine.get(Display).data.alpha[actors] = 0.5
```

---

## 4. Scores and Menus

With a [camera](./camera), the world moves. A node with `fixed` stays on screen, with its children. Its position is then a position in the view, where (0, 0) is the top left:

```ts
const hud = createNode(engine, [Display({ fixed: true })])
const score = createNode(engine, [
  Transform({ x: 16, y: 16 }),
  Text({ text: '0', anchorX: 0, anchorY: 0 }),
])
addChild(engine, hud, score)
```

Fixed nodes are drawn over all the others.

---

## 5. The Size of the Game

With `fitTo`, the canvas takes all the room it can in the window, with the same proportions:

```ts
engine.use(pixiPlugin({ app, fitTo: window }))
```

The game does not change: the view is still 800 by 600, on a phone and on a big screen. Images and texts use all the pixels of the screen. This CSS puts the canvas in the middle:

```css
body {
  margin: 0;
  height: 100vh;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: black;
}
```

Give an element instead of `window` to stay inside of it. It needs a size of its own.

To show more of the world on a bigger screen instead, use the `resizeTo` option of PixiJS. The size of the view then changes: read it in `engine.context.view`.

```ts
await app.init({ resizeTo: window })
engine.use(pixiPlugin({ app }))
```

---

## 6. Using PixiJS Directly

`getContainer` gives the PixiJS container of a node, to add filters, masks or blend modes:

```ts
import { getContainer } from '@ineka/pixi'

getContainer(engine, ghost)!.filters = [new PIXI.BlurFilter()]
```

The plugin sets its position, rotation and scale, and what `Display` controls. The rest is yours.

To draw a node with any other PixiJS object, put it in `Render`:

```ts
import { graphics, Render } from '@ineka/pixi'

createNode(engine, [
  Transform(),
  Render({ container: new PIXI.TilingSprite({ texture, width: 800, height: 600 }) }),
])

createNode(engine, [
  Transform(),
  graphics(g => g.moveTo(0, 0).lineTo(50, 80).stroke({ width: 2, color: 'white' })),
])
```

- The object is destroyed with its node.
- `Render` holds a live object, so it is not saved in scenes.
- In PixiJS, sprites, graphics and texts cannot have children. The children of such a node still follow it and are drawn over it, but its alpha and filters do not apply to them. Put the object in a `PIXI.Container` when you need that.

For objects that are not nodes, such as particles, use the containers of the plugin. `world` moves with the camera, and `overlay` does not:

```ts
engine.context.pixi!.world.addChild(particles)
```
