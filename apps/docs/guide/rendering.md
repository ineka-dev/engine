---
description: Draw shapes, texts, sprites and animations with PixiJS, choose what is on top, fit the screen
---

# Rendering

`@ineka/pixi` draws your nodes with [PixiJS](https://pixijs.com) v8. You say what to draw with traits, and the plugin creates and updates the PixiJS objects for you.

<Example name="rendering-robot" keys="Three nodes. A system changes their data, and the drawing follows" />

```bash
npm install @ineka/pixi pixi.js
```

Create the PixiJS application, then give it to the plugin:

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

The position, rotation and scale come from `Transform`. Without a [camera](./camera), (0, 0) is the top left of the view, and `y` goes down. The children of a node move with it.

## Draw a shape, a text or an image

| You want | Use |
| --- | --- |
| A rectangle or a circle | `Shape` |
| A score, a label | `Text` |
| An image | `Sprite` |
| An animated character | [`SpriteAnimation`](#animate-a-character) |
| Lines, a tiled background, your own PixiJS object | [`Render`](#use-pixijs-directly) |

```ts
import { Shape, Sprite, Text } from '@ineka/pixi'

const button = createNode(engine, [
  Transform({ x: 400, y: 300 }),
  Shape({ width: 200, height: 60, color: '#ff8800', outlineWidth: 3 }),
  Text({ text: 'Play', size: 28 }),
])
const hero = createNode(engine, [Transform(), Sprite({ texture: 'hero.png' })])
```

One node can have several of them, like this button. The plugin draws the shape first, then the image, then the text.

They are centered on their node. `anchorX` and `anchorY` change that: `0` is the left or the top, `1` is the right or the bottom. A character with `anchorY: 1` has its feet at the position of the node, which makes it easy to put on the ground.

To change what is on screen, change the data:

```ts
engine.get(Text).data.text[button] = 'Again'
engine.get(Sprite).data.flipX[hero] = 1 // Looks the other way
engine.get(Sprite).data.tint[hero] = '#ff8080' // Red for a hit
```

The plugin builds a shape or a text again only if its data has changed. These traits hold numbers and strings, so [scenes](./scenes) can save them.

## Load textures

`Sprite` finds its texture by name. It looks in [`@ineka/assets`](./assets) first:

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { textureLoader } from '@ineka/pixi'

engine.use(assetsPlugin({ loaders: [textureLoader] }))
await loadAssets(engine, { hero: 'images/hero.png' })

createNode(engine, [Transform(), Sprite({ texture: 'hero' })])
```

Then it looks in what PixiJS has loaded, by URL, alias or name of a frame in a spritesheet:

```ts
await PIXI.Assets.load('images/hero.png')

createNode(engine, [Transform(), Sprite({ texture: 'images/hero.png' })])
```

::: warning A sprite does not load its file
You see nothing until the texture is there, and the console says it once: `No texture is loaded as "hero": nothing is drawn until it is.` The sprite appears as soon as you load it.
:::

### Pixel art

PixiJS smooths the images that you make bigger. For sharp pixels, add this line before you load them:

```ts
PIXI.TextureStyle.defaultOptions.scaleMode = 'nearest'
```

## Animate a character

`SpriteAnimation` plays the frames of a spritesheet: an image that holds all the frames, and a JSON file that says where each one is. TexturePacker and other tools make both.

<Example name="rendering-hero" region="animation" keys="Left and Right run, Space jumps" touch="ArrowLeft ArrowRight Space" />

A spritesheet is a JSON file, like any other data, so name its loader:

```ts
import { loadAssets } from '@ineka/assets'
import { SpriteAnimation, spritesheetLoader } from '@ineka/pixi'

await loadAssets(engine, {
  hero: { src: 'images/hero.json', loader: spritesheetLoader },
})

const hero = createNode(engine, [
  Transform({ x: 100 }),
  SpriteAnimation({ sheet: 'hero', animation: 'run', fps: 12 }),
])
```

`animation` is one of the `animations` of the file. Leave it empty to play all the frames. You can write the same name at each frame, as the game above does: the animation restarts when the name changes.

`SpriteAnimation` shows its frames in a `Sprite`, and adds one to the node for you. Add it yourself to set its anchor or its tint.

For a jump or an attack, turn `loop` off and wait for `finished`:

```ts
const { data } = engine.get(SpriteAnimation)

data.animation[hero] = 'attack' // Starts from its first frame
data.loop[hero] = 0

if (data.finished[hero]) {
  // The attack is over. Its last frame stays on screen.
}
data.frame[hero] = 0 // Plays it again
```

`fps: 0` holds the current frame. Animations stop while the engine is paused, and follow `engine.time.scale`.

## Choose what is on top

A child is drawn over its parent, and a new node over the older ones. `Display` changes this order with `z`: a node with a higher `z` is drawn over the others. Without `Display`, `z` is `0`.

```ts
import { Display } from '@ineka/pixi'

createNode(engine, [Transform(), Sprite({ texture: 'cloud' }), Display({ z: 10 })])
```

In a game seen from above, copy `y` into `z`. The character then walks behind a tree and in front of the next one:

<Example name="rendering-layers" region="depth" keys="Arrows walk around the trees" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

`z` orders the children of the same node, so a node and its children stay together. The leaves of these trees follow the `z` of their trunk. A parent that draws nothing and has no `Display` does not count: its children are ordered with the nodes around it.

To make layers, group nodes under a `Display`:

```ts
const background = createNode(engine, [Display({ z: -10 })])
const actors = createNode(engine, [Display()])
addChild(engine, actors, hero)
```

A child with a negative `z` is drawn behind its parent. Use it for a shadow.

### Hide or fade a group

`alpha` and `visible` apply to the node with all its children:

```ts
engine.get(Display).data.alpha[actors] = 0.5
engine.get(Display).data.visible[background] = 0
```

## Keep a score on screen

With a [camera](./camera), the world moves. A node with `fixed` stays on screen, with its children. Its position is then a position in the view, where (0, 0) is the top left:

```ts
const hud = createNode(engine, [Display({ fixed: true })])
const score = createNode(engine, [
  Transform({ x: 16, y: 16 }),
  Text({ text: '0', anchorX: 0, anchorY: 0 }),
])
addChild(engine, hud, score)
```

Fixed nodes are drawn over all the others. See [Menus and pause](./menus) for buttons.

## Fit the game to the screen

| You want | Use |
| --- | --- |
| The same game on a phone and on a big screen (start here) | `fitTo` |
| A bigger screen that shows more of the world | `resizeTo` |

With `fitTo`, the canvas takes all the room it can and keeps its proportions:

```ts
engine.use(pixiPlugin({ app, fitTo: window }))
```

The view is still 800 by 600 for your code. Shapes and texts use all the pixels of the screen, so they stay sharp. This CSS puts the canvas in the middle:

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

Give an element in place of `window` to stay inside of it. That element needs a size of its own, which does not come from the canvas.

`resizeTo` is an option of PixiJS. The size of the view changes with the window, so read it in `engine.context.view` each time you need it:

```ts
await app.init({ resizeTo: window })
engine.use(pixiPlugin({ app }))

const { width, height } = engine.context.view!
```

## Use PixiJS directly

`getContainer` gives the PixiJS container of a node, to add filters, masks or blend modes:

```ts
import { getContainer } from '@ineka/pixi'

getContainer(engine, ghost)!.filters = [new PIXI.BlurFilter()]
```

The plugin sets its position, rotation and scale, and what `Display` controls. The rest is yours.

To draw a node with another PixiJS object, put it in `Render`. `graphics` is a shortcut for lines and free shapes:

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

- The plugin destroys the object with its node.
- `Render` holds a live object, so scenes do not save it.
- In PixiJS, sprites, graphics and texts cannot have children. The children of such a node still follow it and are drawn over it, but its alpha and filters do not apply to them. Put the object in a `PIXI.Container` when you need that.

For objects that are not nodes, such as particles, use the containers of the plugin. `world` moves with the camera, and `overlay` stays on screen:

```ts
engine.context.pixi!.world.addChild(particles)
```
