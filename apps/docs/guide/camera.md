# Camera

`@ineka/camera` shows a part of a world that is bigger than the screen. It follows a node, stays in the level, zooms and shakes.

```bash
npm install @ineka/camera
```

```ts
import { Camera, cameraPlugin } from '@ineka/camera'
import { createNode, getNodeRef } from '@ineka/engine'

engine.use(pixiPlugin({ app }))
engine.use(cameraPlugin())

const camera = createNode(engine, [
  Camera({ target: getNodeRef(engine, player) }),
])
```

A camera is a node like the others. What is at its position is at the center of the view, and the view turns with it.

Without a camera, the world position (0, 0) is at the top left of the view.

---

## 1. Following a Node

```ts
Camera({
  target: getNodeRef(engine, player),
  smoothing: 0.1,
  offsetY: -80,
  deadZoneWidth: 120,
  deadZoneHeight: 60,
})
```

- `smoothing` is how many seconds the camera takes to go half the way to its target. With `0`, it is never late. It feels the same at any refresh rate.
- `offsetX` and `offsetY` make it look next to the target, here a bit above.
- `deadZoneWidth` and `deadZoneHeight` are the size of an area in the middle of the view where the target moves without the camera.

The camera starts on its target. When the target is destroyed, it stays where it is.

After a teleport, the camera travels to the new place. To be there at once, call `snapCamera`:

```ts
import { snapCamera } from '@ineka/camera'
import { setWorldPosition } from '@ineka/engine'

setWorldPosition(engine, player, checkpoint.x, checkpoint.y)
engine.snap(player)
snapCamera(engine)
```

---

## 2. Staying in the Level

```ts
Camera({
  target: getNodeRef(engine, player),
  bounds: { x: 0, y: 0, width: 3000, height: 600 },
})
```

The view does not show what is out of the `bounds`, at any zoom. When the level is smaller than the view, it is centered.

---

## 3. Moving It Yourself

Without a target, move the node of the camera like any other one:

```ts
const transform = engine.get(Transform)
const cameras = engine.get(Camera)

engine.addSystem('step', (engine, delta) => {
  transform.data.x[camera] += 100 * delta
  cameras.data.zoom[camera] = 1.5
  transform.data.rotation[camera] = 0.1
}, { name: 'travelling' })
```

`zoom` set to `2` shows everything twice as big.

---

## 4. Shaking

```ts
import { shakeCamera } from '@ineka/camera'

shakeCamera(engine)
shakeCamera(engine, { strength: 25, duration: 0.6, rotation: 0.02 })
```

`strength` is in pixels of the view, `duration` in seconds and `rotation` in radians. The shake fades out by itself. Only the view moves, so it can show a little of what is out of the bounds.

---

## 5. Several Cameras

The camera that is used is the last one added, among the ones that are `active`. So a second camera takes over as soon as it is created, and the first one comes back when it is destroyed:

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

---

## 6. What Is in the View

`getVisibleArea` gives the part of the world that is on screen, for example to create enemies just out of sight:

```ts
import { getVisibleArea } from '@ineka/camera'

const area = getVisibleArea(engine)! // Null without a renderer
createEnemy(engine, area.x + area.width + 50, 300)
```

To convert a single position, use the view:

```ts
const { x, y } = engine.context.view!.viewToWorld(400, 300)
```

A score or a menu must not move with the world: see [Scores and Menus](./rendering#_4-scores-and-menus).

In the [editor](./editor), the `Camera` debug layer shows the bounds and the dead zone.
