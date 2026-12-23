---
description: Follow a node, stay in the level, zoom, shake, switch between cameras
---

# Camera

A level is often bigger than the screen. `@ineka/camera` chooses which part of it the player sees.

<Example name="camera" region="camera" keys="Arrows move, Space zooms out" try="set SMOOTHING to 0.6" touch="ArrowLeft ArrowUp ArrowDown ArrowRight Space" />

```bash
npm install @ineka/camera
```

It needs a renderer, such as [`@ineka/pixi`](./rendering) or [`@ineka/three`](./three):

```ts
import { Camera, cameraPlugin } from '@ineka/camera'
import { createNode, getNodeRef } from '@ineka/engine'

engine.use(pixiPlugin({ app }))
engine.use(cameraPlugin())

const camera = createNode(engine, [
  Camera({ target: getNodeRef(engine, player) }),
])
```

A camera is a node like the others. The view is centered on its position, and turns with it. Without a camera, the world position (0, 0) is at the top left of the view.

## Follow a node

```ts
Camera({
  target: getNodeRef(engine, player),
  smoothing: 0.1,
  offsetY: -80,
})
```

- `smoothing` is how many seconds the camera takes to go half the way to its target. With `0`, it is on its target at each frame. Try `0.1` for an action game and `0.3` for a calm one.
- `offsetX` and `offsetY` make it look next to the target, here 80 units above.

The camera starts on its target. If you destroy the target, the camera stays where it is.

::: details Why the smoothing is the same at 60 and 144 Hz
The usual line, `camera.x += (target.x - camera.x) * 0.1`, moves a tenth of the way at each frame, so a faster screen gets a faster camera. This one uses the time of the frame:

```ts
const part = 1 - 2 ** (-delta / smoothing)
x += (goal - x) * part
```

`smoothing` is the half-life of the distance. One frame of 20 ms does the same as two of 10 ms.

Behind a target that moves at a constant speed, the camera stays late by `speed * smoothing / ln(2)`: 87 units for a speed of 400 and a smoothing of 0.15. To show what is ahead of the player, set `offsetX` to more than that, in the direction of the move.

The camera moves in the `render` phase, where `Transform` holds the position between two fixed steps. It follows the smooth picture, and does not vibrate against it.

Source: [`camera.ts`](https://github.com/ineka-dev/engine/blob/main/packages/camera/src/camera.ts).
:::

::: tip The camera travels after a teleport
Call `snapCamera` to put it on its target at once:

```ts
import { snapCamera } from '@ineka/camera'
import { setWorldPosition } from '@ineka/engine'

setWorldPosition(engine, player, checkpoint.x, checkpoint.y)
engine.snap(player)
snapCamera(engine)
```
:::

## Ignore small moves

A camera that copies each step of the player can tire the eyes. A dead zone is an area in the middle of the view where the player moves without the camera:

```ts
Camera({
  target: getNodeRef(engine, player),
  deadZoneWidth: 240,
  deadZoneHeight: 120,
})
```

The size is in world units, so a zoom of `2` makes the area twice as big on screen.

## Stay in the level

```ts
Camera({
  target: getNodeRef(engine, player),
  bounds: { x: 0, y: 0, width: 3000, height: 600 },
})
```

The view does not show what is out of the `bounds`, at any zoom. If the level is smaller than the view, it is centered.

## Zoom and move it yourself

`zoom` set to `2` shows everything twice as big, and `0.5` shows twice as much of the world in each direction. It is a number in a trait, so a [tween](./tween) can animate it:

```ts
import { easeInOutSine, tween } from '@ineka/tween'

tween(engine, camera, Camera, { zoom: 2 }, { duration: 0.6, ease: easeInOutSine })
```

Without a target, move the node of the camera like any other one:

```ts
engine.addSystem('step', (engine, delta) => {
  engine.get(Transform).data.x[camera] += 100 * delta
}, { name: 'travelling' })
```

::: details How to make a background with depth
Far things move less on screen than near ones. For this effect, the parallax, move the background once the camera has moved and before the drawing. Here the hills follow half of the way:

```ts
engine.addSystem('render', (engine) => {
  const { x } = engine.get(Transform).data
  x[hills] = x[camera] * 0.5
}, { name: 'parallax', after: 'camera', before: 'pixi' })
```

`0` is a thing of the world, and `1` is a thing that never moves on screen. In the `step` phase, the hills would use the camera of the previous frame, and shake a little.

For a sky that never moves, make it a child of the camera, with a negative `z`: `addChild(engine, camera, sky)`. `Display({ fixed: true })` does not work here, because fixed nodes are drawn over the world.
:::

## Shake the view

A short shake shows that something was heavy, such as an explosion or a hit on the player:

```ts
import { shakeCamera } from '@ineka/camera'

shakeCamera(engine, { strength: 20, duration: 0.5, rotation: 0.02 })
```

| Option | Default | |
| --- | --- | --- |
| `strength` | `10` | How far the view moves at the start, in pixels of the view |
| `duration` | `0.3` | In seconds. The shake fades out |
| `rotation` | `0` | How far the view turns at the start, in radians |

Shakes do not add up: a weak one does not replace a stronger one that still plays. Only the view moves, so it can show a little of what is out of the bounds. Draw your background a bit bigger than the level.

::: warning Nothing shakes
`shakeCamera` needs a `Camera` node. For a game on one screen, put a camera in the middle of it: `createNode(engine, [Transform({ x: 400, y: 300 }), Camera()])`.
:::

## Switch between cameras

The engine uses the last camera that you added, among the ones that are `active`. A second camera takes over as soon as you create it, and the first one comes back when you destroy the second:

```ts
const cutscene = createNode(engine, [
  Transform({ x: 2000, y: 300 }),
  Camera({ zoom: 2 }),
])
// Later:
destroyNode(engine, cutscene)
```

To keep them all and choose one, call `activateCamera(engine, bossCamera)`.

## Know what is in the view

`getVisibleArea` gives the part of the world that is on screen. Use it to create enemies out of sight:

```ts
import { getVisibleArea } from '@ineka/camera'

const area = getVisibleArea(engine)! // Null without a renderer
createEnemy(engine, area.x + area.width + 50, 300)
```

To convert a single position, use the view:

```ts
const { x, y } = engine.context.view!.viewToWorld(400, 300)
```

A score or a menu must stay still while the world moves: see [Keep a score on screen](./rendering#keep-a-score-on-screen).
