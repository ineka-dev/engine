---
description: Follow a node, stay in the level, zoom, shake, switch between cameras
---

# Camera

`@ineka/camera` chooses which part of the level the player sees.

<Example name="camera" region="camera" keys="Arrows move, Space zooms out" try="set SMOOTHING to 0.6" touch="ArrowLeft ArrowUp ArrowDown ArrowRight Space" />

```bash
npm install @ineka/camera
```

```ts
import { Camera, cameraPlugin } from '@ineka/camera'
import { createNode, getNodeRef } from '@ineka/engine'

engine.use(pixiPlugin({ app })) // Or threePlugin
engine.use(cameraPlugin())

const camera = createNode(engine, [
  Camera({ target: getNodeRef(engine, player) }),
])
```

A camera is a node. The view is centered on its position and turns with it.

## Follow a node

```ts
Camera({
  target: getNodeRef(engine, player),
  smoothing: 0.1,
  offsetY: -80,
})
```

- `smoothing` is how many seconds the camera takes to go half the way to its target. Try `0.1` for an action game and `0.3` for a calm one. `0` follows without delay.
- `offsetX` and `offsetY` make it look next to the target, here 80 units above.

If you destroy the target, the camera stays where it is.

::: details The same smoothing at 60 and 144 Hz
The usual line, `camera.x += (target.x - camera.x) * 0.1`, runs faster on a faster screen. This camera uses the time of the frame:

```ts
const part = 1 - 2 ** (-delta / smoothing)
x += (goal - x) * part
```

Behind a target at a constant speed, it stays late by `speed * smoothing / ln(2)`: 87 units for a speed of 400 and a smoothing of 0.15. To show what is ahead, set `offsetX` to more than that.
:::

After a teleport, put the camera on its target at once:

```ts
import { snapCamera } from '@ineka/camera'
import { setWorldPosition } from '@ineka/engine'

setWorldPosition(engine, player, checkpoint.x, checkpoint.y)
engine.snap(player)
snapCamera(engine)
```

## Ignore small moves

A dead zone is an area in the middle of the view where the player moves without the camera. Its size is in world units:

```ts
Camera({
  target: getNodeRef(engine, player),
  deadZoneWidth: 240,
  deadZoneHeight: 120,
})
```

## Stay in the level

The view does not leave the `bounds`, at any zoom:

```ts
Camera({
  target: getNodeRef(engine, player),
  bounds: { x: 0, y: 0, width: 3000, height: 600 },
})
```

## Zoom and move it yourself

With a `zoom` of `2`, everything is twice as big. A [tween](./tween) can animate it:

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

::: details Make a background with depth
Far things move less on screen than near ones. Move the background after the camera and before the drawing. These hills follow half of the way:

```ts
engine.addSystem('render', (engine) => {
  const { x } = engine.get(Transform).data
  x[hills] = x[camera] * 0.5
}, { name: 'parallax', after: 'camera', before: 'pixi' })
```

For a sky that stays in place, make it a child of the camera with a negative `z`: `addChild(engine, camera, sky)`.
:::

## Shake the view

```ts
import { shakeCamera } from '@ineka/camera'

shakeCamera(engine, { strength: 20, duration: 0.5, rotation: 0.02 })
```

| Option | Default | |
| --- | --- | --- |
| `strength` | `10` | How far the view moves at the start, in pixels |
| `duration` | `0.3` | In seconds. The shake fades out |
| `rotation` | `0` | How far the view turns at the start, in radians |

A weak shake does not replace a stronger one that still plays. The view can show a little of what is out of the bounds, so draw your background a bit bigger than the level.

::: warning Nothing shakes
`shakeCamera` needs a `Camera` node. For a game on one screen, put one in the middle: `createNode(engine, [Transform({ x: 400, y: 300 }), Camera()])`.
:::

## Switch between cameras

A new camera takes over. The first one comes back when you destroy it:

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

Use `getVisibleArea` to create enemies out of sight:

```ts
import { getVisibleArea } from '@ineka/camera'

const area = getVisibleArea(engine)! // Null without a renderer
createEnemy(engine, area.x + area.width + 50, 300)
```

To convert one position, use the view:

```ts
const { x, y } = engine.context.view!.viewToWorld(400, 300)
```

For a score or a menu, see [Keep a score on screen](./rendering#keep-a-score-on-screen).
