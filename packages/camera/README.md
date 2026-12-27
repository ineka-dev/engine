# @ineka/camera

A camera for [Ineka](https://github.com/ineka-dev/engine) games. It follows a node, stays in the level, zooms and shakes. It needs a renderer, such as `@ineka/pixi` or `@ineka/three`.

```bash
npm install @ineka/camera
```

```ts
import { Camera, cameraPlugin, shakeCamera } from '@ineka/camera'
import { createNode, getNodeRef } from '@ineka/engine'

engine.use(pixiPlugin({ app }))
engine.use(cameraPlugin())

const camera = createNode(engine, [Camera({
  target: getNodeRef(engine, player),
  smoothing: 0.1,
  bounds: { x: 0, y: 0, width: 3000, height: 600 },
})])

engine.get(Camera).data.zoom[camera] = 2
shakeCamera(engine, { strength: 20 })
```

## Fields of `Camera`

- `active` (`true`): among several active cameras, the last one added is used.
- `zoom` (`1`)
- `target`: a reference to the node to follow. Without one, move the node of the camera yourself.
- `smoothing` (`0`): how many seconds it takes to go half the way to the target.
- `offsetX`, `offsetY` (`0`): how far from the target the camera looks.
- `deadZoneWidth`, `deadZoneHeight` (`0`): the area where the target moves without the camera.
- `bounds` (`null`): the part of the world that the view does not leave.

A camera has the position and the rotation of its node.

## Functions

- `shakeCamera(engine, { strength, duration, rotation })`
- `snapCamera(engine)`: puts the camera on its target at once, after a teleport.
- `activateCamera(engine, camera)`, `getActiveCamera(engine)`
- `getVisibleArea(engine)`: the part of the world that is in the view.

In `@ineka/editor`, the `Camera` debug layer shows the bounds and the dead zone.

[Read the guide](https://ineka-dev.github.io/engine/guide/camera)
