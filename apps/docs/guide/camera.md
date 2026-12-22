---
description: Follow a node, stay in the level, zoom, shake, switch between cameras
---

# Camera

`@ineka/camera` shows a part of a world that is bigger than the screen. Your camera can follow a node, stay in the level, zoom and shake.

<Example name="camera-follow" keys="Arrows move, Space zooms out" touch="ArrowLeft ArrowUp ArrowDown ArrowRight Space" />

```bash
npm install @ineka/camera
```

It needs a renderer, such as [`@ineka/pixi`](./rendering):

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

- `smoothing` is how many seconds the camera takes to go half the way to its target. With `0`, it is on its target at each frame. Try `0.1` for an action game and `0.3` for a calm one. It feels the same on a 60 Hz and a 144 Hz screen.
- `offsetX` and `offsetY` make it look next to the target, here 80 units above.

The camera starts on its target. If you destroy the target, the camera stays where it is.

::: tip Teleport the player
After a teleport, a camera with `smoothing` travels to the new place. Call `snapCamera` to be there at once:

```ts
import { snapCamera } from '@ineka/camera'
import { setWorldPosition } from '@ineka/engine'

setWorldPosition(engine, player, checkpoint.x, checkpoint.y)
engine.snap(player)
snapCamera(engine)
```
:::

## Ignore small moves

A camera that copies each step of the player can tire the eyes. `deadZoneWidth` and `deadZoneHeight` give the size of an area in the middle of the view. The camera waits as long as the target stays in it.

<Example name="camera-dead-zone" region="camera" keys="Left and Right move. The world scrolls once you push the blue frame" touch="ArrowLeft ArrowRight" />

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
const transform = engine.get(Transform)

engine.addSystem('step', (engine, delta) => {
  transform.data.x[camera] += 100 * delta
  transform.data.rotation[camera] = 0.1
}, { name: 'travelling' })
```

## Shake the view

<Example name="camera-shake" region="hit" keys="Space drops the hammer" touch="Space" />

`shakeCamera(engine)` is enough for a small hit. All its options:

| Option | Default | |
| --- | --- | --- |
| `strength` | `10` | How far the view moves at the start, in pixels of the view |
| `duration` | `0.3` | In seconds. The shake fades out |
| `rotation` | `0` | How far the view turns at the start, in radians. Try `0.02` |

A weak shake does not replace a stronger one that still plays. The position of the camera does not change, so the view can show a little of what is out of the bounds. Draw your background a bit bigger than the level.

::: warning A shake needs a camera
`shakeCamera` does nothing in a game without a `Camera` node. For a game on one screen, put a camera in the middle of it: `createNode(engine, [Transform({ x: 400, y: 300 }), Camera()])`.
:::

## Switch between cameras

The engine uses the last camera that you added, among the ones that are `active`. A second camera takes over as soon as you create it, and the first one comes back when you destroy the second:

```ts
const cutscene = createNode(engine, [Camera({ zoom: 2 }), Transform({ x: 2000, y: 300 })])
// Later:
destroyNode(engine, cutscene)
```

To keep them all and choose one:

```ts
import { activateCamera } from '@ineka/camera'

activateCamera(engine, bossCamera)
```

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

In the [editor](./editor), the `Camera` debug layer shows the bounds and the dead zone.
