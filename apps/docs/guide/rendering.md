---
description: Draw shapes, texts, sprites and animations with PixiJS, choose what is on top, fit the screen
---

# Rendering

`@ineka/pixi` draws your nodes with [PixiJS](https://pixijs.com) v8. For models and a camera in space, see [3D](./three).

<Example name="sprites" region="animation" keys="Left and Right run, Space jumps" try="set the 10 of the running fps to 30" touch="ArrowLeft ArrowRight Space" />

```bash
npm install @ineka/pixi pixi.js
```

Create the PixiJS application, then give it to the plugin:

```ts
import { createNode, Engine, Transform } from '@ineka/engine'
import { pixiPlugin, Shape } from '@ineka/pixi'
import * as PIXI from 'pixi.js'

const app = new PIXI.Application()
await app.init({ width: 800, height: 600, backgroundColor: '#17181a' })
document.body.appendChild(app.canvas)

const engine = new Engine()
engine.use(pixiPlugin({ app }))

createNode(engine, [
  Transform({ x: 400, y: 570 }),
  Shape({ width: 100, height: 20, color: '#2b90ff', cornerRadius: 6 }),
])
engine.run()
```

Without a [camera](./camera), (0, 0) is the top left of the view and `y` goes down.

## Draw a shape, a text or an image

| You want | Use |
| --- | --- |
| A rectangle or a circle | `Shape` |
| A score, a label | `Text` |
| An image | `Sprite`, once its texture is [loaded](#load-textures) |
| An animated character | [`SpriteAnimation`](#animate-a-character) |
| Lines, a tiled background, your own PixiJS object | [`Render`](#use-pixijs-directly) |

One node can have several of them:

```ts
import { Shape, Text } from '@ineka/pixi'

const button = createNode(engine, [
  Transform({ x: 400, y: 300 }),
  Shape({ width: 200, height: 60, color: '#2b90ff', cornerRadius: 8 }),
  Text({ text: 'Play', size: 28 }),
])
```

A picture is centered on its node. Set `anchorY: 1` to put the feet of a character at the position of its node.

Change the data to change the screen:

```ts
engine.get(Text).data.text[button] = 'Again'
engine.get(Sprite).data.flipX[hero] = 1 // Looks the other way
engine.get(Sprite).data.tint[hero] = '#ff8080' // Red for a hit
```

::: details What does a change cost?
| You change | The plugin |
| --- | --- |
| `Transform` | Moves a container: cheap |
| `Sprite` | Sets the anchor, the tint or the texture: cheap |
| `Shape` | Builds its geometry again |
| `Text` | Draws the text, then sends the image to the graphics card |

For many shapes that grow at once, animate `scaleX` and leave `width` alone. For a clock, `time.toFixed(0)` draws the text once per second. For many texts that change at each frame, put a `PIXI.BitmapText` in [`Render`](#use-pixijs-directly).
:::

## Load textures

A `Sprite` finds its texture by name. Load the file first with [`@ineka/assets`](./assets):

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { Sprite, textureLoader } from '@ineka/pixi'

engine.use(assetsPlugin({ loaders: [textureLoader] }))
await loadAssets(engine, { hero: 'images/hero.png' })

const hero = createNode(engine, [Transform(), Sprite({ texture: 'hero' })])
```

The name can also be a frame of a spritesheet, or a URL that you loaded with `PIXI.Assets.load`.

::: warning The sprite does not show
The console tells you when no texture has this name. Load the file before you create the sprite.
:::

**Pixel art.** PixiJS smooths the images that you make bigger. For sharp pixels, add this line before you load them:

```ts
PIXI.TextureStyle.defaultOptions.scaleMode = 'nearest'
```

**SVG.** PixiJS turns an SVG into a picture at the size of the file. Name it `star@4x.svg` to get four times the pixels at the same size in the game.

## Animate a character

`SpriteAnimation` plays a spritesheet: an image with all the frames, and a JSON file that says where each one is. TexturePacker makes both.

```ts
import { SpriteAnimation, spritesheetLoader } from '@ineka/pixi'

await loadAssets(engine, {
  hero: { src: 'images/hero.json', loader: spritesheetLoader },
})

const hero = createNode(engine, [
  Transform({ x: 100 }),
  SpriteAnimation({ sheet: 'hero', animation: 'run', fps: 12 }),
])
```

You can write the same `animation` at each frame. It restarts when the name changes.

For an attack, turn `loop` off and wait for `finished`:

```ts
const { data } = engine.get(SpriteAnimation)

data.animation[hero] = 'attack' // Starts from its first frame
data.loop[hero] = 0

if (data.finished[hero])
  data.frame[hero] = 0 // Plays it again
```

`SpriteAnimation` adds a `Sprite` to the node. Add it yourself to set its anchor or its tint. After a slow frame, an animation skips pictures to stay in time, so do not wait for one exact `frame`.

## Choose what is on top

A node with a higher `z` is drawn over the others. Without `Display`, `z` is `0`:

```ts
import { Display } from '@ineka/pixi'

createNode(engine, [Sprite({ texture: 'sky' }), Display({ z: -10 })])
createNode(engine, [Sprite({ texture: 'cloud' }), Display({ z: 10 })])
```

With the same `z`, the last node you created is on top. A child is drawn over its parent, or behind it with a negative `z`.

In a game seen from above, copy `y` into `z`. The player then walks behind a tree and in front of the next one:

```ts
const depthSystem = defineSystem([Transform, Display], (engine, delta, id, transform, display) => {
  display.data.z[id] = transform.data.y[id]
})
engine.addSystem('step', depthSystem, { name: 'depth' })
```

Give `anchorY: 1` to the trees and the player, so that `y` is where they touch the ground.

### Hide or fade a group

The `Display` of a parent applies to its children:

```ts
const background = createNode(engine, [Display({ z: -10 })])
addChild(engine, background, cloud)

engine.get(Display).data.alpha[background] = 0.5
engine.get(Display).data.visible[background] = 0
```

## Keep a score on screen

A node with `fixed` stays in place while the [camera](./camera) moves. Its position counts from the top left of the view:

```ts
const score = createNode(engine, [
  Transform({ x: 16, y: 16 }),
  Text({ text: '0', anchorX: 0, anchorY: 0 }),
  Display({ fixed: true }),
])
```

Fixed nodes are drawn over the others. See [Menus and pause](./menus) for buttons.

## Fit the game to the screen

With `fitTo`, the canvas takes the room it can and keeps its proportions. Your code still counts 800 by 600:

```ts
engine.use(pixiPlugin({ app, fitTo: window }))
```

This CSS puts the canvas in the middle:

```css
body {
  margin: 0;
  height: 100vh;
  display: grid;
  place-items: center;
  overflow: hidden;
}
```

`fitTo` also takes an element, which needs a size of its own.

To show more of the world on a bigger screen, use `resizeTo` from PixiJS. The size of the view then changes with the window:

```ts
await app.init({ resizeTo: window })
engine.use(pixiPlugin({ app }))

const { width, height } = engine.context.view!
```

## Use PixiJS directly

`getContainer` gives the PixiJS container of a node, for filters, masks or blend modes:

```ts
import { getContainer } from '@ineka/pixi'

getContainer(engine, hero)!.filters = [new PIXI.BlurFilter()]
```

`Render` holds any PixiJS object, and `graphics` is a shortcut for lines and free shapes. The plugin destroys the object with its node:

```ts
import { graphics, Render } from '@ineka/pixi'

createNode(engine, [
  Transform(),
  Render({ container: new PIXI.TilingSprite({ texture, width: 800, height: 600 }) }),
])
createNode(engine, [
  Transform(),
  graphics(g => g.moveTo(0, 0).lineTo(50, 80).stroke({ width: 2, color: '#2b90ff' })),
])
```

[Scenes](./scenes) do not save `Render`. For objects that are not nodes, such as particles, use `engine.context.pixi`. Its `world` moves with the camera, and its `overlay` stays on screen:

```ts
engine.context.pixi!.world.addChild(particles)
```

::: details How do nodes become a PixiJS scene?
Each node that draws gets a `PIXI.Container`, with what its traits draw and the containers of its children. An alpha, a mask or a filter applies to the group.

PixiJS sprites, graphics and texts cannot have children. If `Render` holds one of them, the children follow it, but its alpha and filters do not reach them. Put the object in a `PIXI.Container` when you need that.

The plugin replaces the ticker of the application. The `pixi` system draws in the `render` phase. To use the smooth positions of a frame, run before it:

```ts
engine.addSystem('render', updateTrail, { name: 'trail', before: 'pixi' })
```
:::
