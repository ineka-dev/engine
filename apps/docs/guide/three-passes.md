---
description: Reflections, glow and motion blur with three.js, simpler copies for a mirror, fewer pixels on a slow computer
---

# 3D passes and effects

A reflection, a glow or a shadow of your own draws the scene more than once. Each time is a pass. This page is for a game that already runs with [`@ineka/three`](./three) and three.js code of your own. For models and copies, you do not need it.

## Name each pass

With the `render` option, you draw the frame in place of the plugin:

```ts
engine.use(threePlugin({
  renderer,
  scene,
  camera,
  fitTo: window,
  onResize: ({ width, height, pixelRatio }) => {
    target.setSize(width * pixelRatio, height * pixelRatio)
  },
  render: (delta, { renderer, scene, camera, measure }) => {
    measure('water', () => {
      renderer.setRenderTarget(target)
      renderer.render(scene, waterCamera)
    })
    measure('scene', () => {
      renderer.setRenderTarget(null)
      renderer.render(scene, camera)
    })
  },
}))
```

`measure` gives a name to a pass. The [Performance window](./performance#see-what-a-pass-draws) of the editor then shows how long the graphics card works on it, and which models it draws. When nobody measures, it only draws.

`onResize` runs before the first frame, then each time the size changes.

## Give a pass its own copies

The [levels](./three#make-far-copies-simpler) and `cull` follow the camera of the game. The camera of a mirror or of a light sees other copies. Draw such a pass in `withCopies`:

```ts
render: (delta, { renderer, scene, camera, measure, withCopies }) => {
  measure('water', () => withCopies({ simpler: 1 }, () => {
    renderer.setRenderTarget(target)
    renderer.render(scene, waterCamera)
  }))
  // …
}
```

| Option | What the pass draws |
| --- | --- |
| `{}` | All the copies, with their level |
| `{ simpler: 1 }` | All the copies, one level simpler than in the scene |
| `{ level: 1 }` | All the copies, with the second level or a simpler one |
| `{ level: Infinity }` | All the copies, with the simplest level |
| `inView: true`, with any of them | Only the copies that the camera of the game sees, with the `margin` of `cull` |

## Know where things were one frame ago

Motion blur and temporal smoothing need the movement of each pixel. For the copies, `before: true` gives the last frame to the shader:

```ts
defineInstances(engine, 'creature', {
  geometry,
  material,
  attributes: { aPhase: [Walk, 'phase'] },
  before: true,
})
```

```glsl
attribute mat4 instanceMatrixBefore;
attribute float aPhase;
attribute float aPhaseBefore;
```

Each of your attributes gets a second one with `Before` in its name. A copy that was not there in the last frame gets its present values, so it does not move.

A mesh without `before` can use the same material, but its shader then has no last frame to read. Test for it, or the mesh is blurred at random:

```glsl
bool hasBefore = instanceMatrixBefore[0].w == 0.0; // 1.0 without `before`
```

For a `Model` or another object of the scene, ask for its last `matrixWorld`:

```ts
const velocity = new THREE.ShaderMaterial({
  uniforms: { matrixBefore: { value: new THREE.Matrix4() } },
  vertexShader,
  fragmentShader,
})
velocity.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
  velocity.uniforms.matrixBefore.value = engine.context.three!.getMatrixBefore(object)
  velocity.uniformsNeedUpdate = true
}
```

Objects can share this material, for example as `scene.overrideMaterial`. three.js only reads `uniformsNeedUpdate` on a `ShaderMaterial`: the materials that it provides cannot get a value for each object this way. `getMatrixBefore` does not know the bones and the morph targets, so an animated character moves as one block. Keep the last matrices of the camera yourself.

## Draw fewer pixels on a slow computer

With `adaptive`, the plugin draws fewer pixels while the graphics card is late, and more again when it has time:

```ts
import { AdaptiveScale, threePlugin } from '@ineka/three'

engine.use(threePlugin({
  renderer,
  scene,
  camera,
  fitTo: window,
  adaptive: new AdaptiveScale(),
}))
```

The canvas keeps its size on the page, and `maxPixelRatio` stays the most. You can see it work: the edges get softer or sharper from one frame to the next. On a sharp screen the change is small. On a screen with a pixel ratio of 1, you notice it in a scene that stands still.

Two options set the limits, as in `new AdaptiveScale({ least: 0.7, framerate: 120 })`:

| Option | Default | |
| --- | --- | --- |
| `least` | `0.6` | The smallest width and height, as a part of the full size. `0.6` draws 36 % of the pixels |
| `framerate` | `60` | The aim, in frames per second |

If you draw in several passes, scale the scene alone. Keep the canvas, the texts and the frames that you blend with the new one at the full size, and the change is harder to see:

```ts
const resolution = new AdaptiveScale({ least: 0.5 })
resolution.watch(engine, (scale) => {
  sceneTarget.setSize(width * scale, height * scale)
})
```

`resolution.scale` is the current scale, for when the window changes. To let the player choose, write to `engine.context.three!.maxPixelRatio` in your menu.

::: details How does it decide?
It looks at windows of 0.7 seconds:

- **Smaller** after two windows in a row where the frames are late and the graphics card is busy. A blast of half a second changes nothing. If your script is what is slow, a smaller picture does not help: it notices this after a second, and goes back.
- **Larger**, one size at a time. It waits 4 seconds when the time of the card says that there is room. A card with little to do slows itself down and seems busy, so without this sign it tries after 10 seconds. When a try was wrong, it goes back within about a second, and waits longer before the next one, up to two and a half minutes.
- **Nothing** in the first two seconds, when a game prepares its shaders, and for 0.4 seconds after each change.

Firefox and Safari do not tell how long the card works. It then uses the time between two frames, and tries more often.

Source: [`adaptive-scale.ts`](https://github.com/ineka-dev/engine/blob/main/packages/three/src/adaptive-scale.ts).
:::
