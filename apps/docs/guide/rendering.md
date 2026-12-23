---
description: Draw shapes, texts, sprites and animations with PixiJS, choose what is on top, fit the screen
---

# Rendering

`@ineka/pixi` puts your nodes on the screen. You draw with shapes and texts, which need no file, or with sprites, which are images. The drawing itself is done by [PixiJS](https://pixijs.com) v8. For models and a camera in space, see [3D](./three).

<Example name="sprites" region="animation" keys="Left and Right run, Space jumps" try="set the 10 of the running fps to 30" touch="ArrowLeft ArrowRight Space" />

```bash
npm install @ineka/pixi pixi.js
```

Create the PixiJS application, which owns the canvas, then give it to the plugin:

```ts
import { createNode, Engine, Transform } from '@ineka/engine'
import { pixiPlugin, Shape } from '@ineka/pixi'
import * as PIXI from 'pixi.js'

const app = new PIXI.Application()
await app.init({ width: 800, height: 600, backgroundColor: '#1c1f2b' })
document.body.appendChild(app.canvas)

const engine = new Engine()
engine.use(pixiPlugin({ app }))

createNode(engine, [
  Transform({ x: 400, y: 570 }),
  Shape({ width: 100, height: 20, color: '#ff9166', cornerRadius: 6 }),
])
engine.run()
```

The position, rotation and scale come from `Transform`. Without a [camera](./camera), (0, 0) is the top left of the view, and `y` goes down. The children of a node move with it.

## Draw a shape, a text or an image

| You want | Use |
| --- | --- |
| A rectangle or a circle | `Shape` |
| A score, a label | `Text` |
| An image | `Sprite`, once its texture is [loaded](#load-textures) |
| An animated character | [`SpriteAnimation`](#animate-a-character) |
| Lines, a tiled background, your own PixiJS object | [`Render`](#use-pixijs-directly) |

One node can have several of them. This button has a shape with a text over it:

```ts
import { Shape, Text } from '@ineka/pixi'

const button = createNode(engine, [
  Transform({ x: 400, y: 300 }),
  Shape({ width: 200, height: 60, color: '#ff9166', cornerRadius: 8 }),
  Text({ text: 'Play', size: 28 }),
])
```

A picture is centered on its node. `anchorX` and `anchorY` change that: `0` is the left or the top, `1` is the right or the bottom. With `anchorY: 1`, the feet of a character are at the position of its node, which makes it easy to put on the ground.

To change what is on screen, change the data:

```ts
engine.get(Text).data.text[button] = 'Again'
engine.get(Sprite).data.flipX[hero] = 1 // Looks the other way
engine.get(Sprite).data.tint[hero] = '#ff8080' // Red for a hit
```

::: details What a change of data costs
At each frame, the plugin compares the fields of `Shape`, `Sprite` and `Text` with the ones it has drawn. While they are equal, it does nothing else.

| You change | The plugin does |
| --- | --- |
| `Transform` | Sets the position, rotation and scale of a container |
| `Sprite` | Sets the anchor, the tint or the texture |
| `Shape` | Clears its `PIXI.Graphics` and builds its geometry again |
| `Text` | Draws the text on a canvas, then sends the image to the graphics card |

The first two are cheap for thousands of nodes. For many shapes that grow at once, animate `scaleX` and not `width`. For a clock, `time.toFixed(0)` draws the text once per second, and `time.toFixed(3)` at each frame.

For many texts that change at each frame, put a `PIXI.BitmapText` in [`Render`](#use-pixijs-directly): it takes its letters from one texture.

Source: [`stage.ts`](https://github.com/ineka-dev/engine/blob/main/packages/pixi/src/stage.ts).
:::

## Load textures

A `Sprite` finds its texture by name, so load the file first with [`@ineka/assets`](./assets):

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { Sprite, textureLoader } from '@ineka/pixi'

engine.use(assetsPlugin({ loaders: [textureLoader] }))
await loadAssets(engine, { hero: 'images/hero.png' })

const hero = createNode(engine, [Transform(), Sprite({ texture: 'hero' })])
```

The name can also be a frame of a spritesheet, or a URL or an alias that you loaded with `PIXI.Assets.load`.

::: warning The sprite does not show
A sprite does not load its file. Until the texture is there, nothing is drawn, and the console says it once: `No texture is loaded as "hero": nothing is drawn until it is.`
:::

### Sharp SVG files

PixiJS turns an SVG into a picture at the `width` and `height` of the file, so it is blurry when you show it larger. Call the file `star@4x.svg` to draw it with four times the pixels. Its size in the game stays the same.

### Pixel art

PixiJS smooths the images that you make bigger. For sharp pixels, add this line before you load them:

```ts
PIXI.TextureStyle.defaultOptions.scaleMode = 'nearest'
```

## Animate a character

`SpriteAnimation` plays the frames of a spritesheet: an image that holds all the frames, and a JSON file that says where each one is. TexturePacker and other tools make both. Name the loader, because other data is JSON too:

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

`animation` is one of the `animations` of the file. You can write the same name at each frame, as the example does: the animation restarts only when the name changes.

`SpriteAnimation` shows its frames in a `Sprite`, and adds one to the node for you. Add it yourself to set its anchor or its tint.

For an attack, turn `loop` off and wait for `finished`:

```ts
const { data } = engine.get(SpriteAnimation)

data.animation[hero] = 'attack' // Starts from its first frame
data.loop[hero] = 0

if (data.finished[hero])
  data.frame[hero] = 0 // Plays it again
```

`fps: 0` holds the current frame. After a slow frame of the screen, an animation skips pictures to stay in time. Do not wait for one exact value of `frame`.

## Choose what is on top

A child is drawn over its parent. Between other nodes, `Display` decides with `z`: a node with a higher `z` is drawn over the others. Without `Display`, `z` is `0`.

```ts
import { Display } from '@ineka/pixi'

createNode(engine, [Sprite({ texture: 'sky' }), Display({ z: -10 })])
createNode(engine, [Sprite({ texture: 'cloud' }), Display({ z: 10 })])
```

With the same `z`, the node that you created last is on top. Give a low `z` to your background, and you can create it whenever you want.

In a game seen from above, copy `y` into `z`. The player then walks behind a tree and in front of the next one:

```ts
const depthSystem = defineSystem([Transform, Display], (engine, delta, id, transform, display) => {
  display.data.z[id] = transform.data.y[id]
})
engine.addSystem('step', depthSystem, { name: 'depth' })
```

Give `anchorY: 1` to the trees and to the player, so that `y` is the place where they touch the ground.

`z` orders the children of the same node, so a node and its children stay together. A child with a negative `z` is drawn behind its parent, which is right for a shadow.

### Hide or fade a group

Put nodes under one parent with a `Display`. Its `z`, `alpha` and `visible` apply to the whole group:

```ts
const background = createNode(engine, [Display({ z: -10 })])
addChild(engine, background, cloud)

engine.get(Display).data.alpha[background] = 0.5
engine.get(Display).data.visible[background] = 0
```

## Keep a score on screen

With a [camera](./camera), the world moves. A node with `fixed` stays on screen, with its children. Its position is then a position in the view, where (0, 0) is the top left:

```ts
const score = createNode(engine, [
  Transform({ x: 16, y: 16 }),
  Text({ text: '0', anchorX: 0, anchorY: 0 }),
  Display({ fixed: true }),
])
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

The view is still 800 by 600 for your code, and shapes and texts stay sharp. This CSS puts the canvas in the middle:

```css
body {
  margin: 0;
  height: 100vh;
  display: grid;
  place-items: center;
  overflow: hidden;
}
```

You can give an element in place of `window`. It needs a size of its own, which does not come from the canvas.

`resizeTo` is an option of PixiJS. The size of the view changes with the window, so read it each time you need it:

```ts
await app.init({ resizeTo: window })
engine.use(pixiPlugin({ app }))

const { width, height } = engine.context.view!
```

## Use PixiJS directly

`getContainer` gives the PixiJS container of a node, to add filters, masks or blend modes:

```ts
import { getContainer } from '@ineka/pixi'

getContainer(engine, hero)!.filters = [new PIXI.BlurFilter()]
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
  graphics(g => g.moveTo(0, 0).lineTo(50, 80).stroke({ width: 2, color: '#ff9166' })),
])
```

The plugin destroys the object with its node. `Render` holds a live object, so [scenes](./scenes) do not save it.

For objects that are not nodes, such as particles, use `engine.context.pixi`. Its `world` moves with the camera, and its `overlay` stays on screen:

```ts
engine.context.pixi!.world.addChild(particles)
```

::: details How the nodes become a PixiJS scene
A node with `Shape`, `Sprite`, `Text` or `Display` gets a `PIXI.Container`, kept in its `Render` trait. It holds what the traits draw and the containers of the children, so an alpha, a mask or a filter applies to a whole group.

In PixiJS, sprites, graphics and texts cannot have children. If `Render` holds one of them, the children of the node still follow it and are drawn over it, but its alpha and filters do not apply to them. Put the object in a `PIXI.Container` when you need that.

The plugin replaces the ticker of the application, which would draw before the engine has moved anything. The `pixi` system runs in the `render` phase: it updates what has changed, places the containers, applies the camera, then calls `app.render()`. To use the final positions, run before it:

```ts
engine.addSystem('render', updateTrail, { name: 'trail', before: 'pixi' })
```

At that moment, `Transform` holds the smooth position between two fixed steps, and not the one that your rules use.

Source: [`plugin.ts`](https://github.com/ineka-dev/engine/blob/main/packages/pixi/src/plugin.ts).
:::
