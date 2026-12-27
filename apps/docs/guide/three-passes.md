---
description: Reflections, glow and motion blur with three.js, simpler copies for a mirror, fewer pixels on a slow computer
---

# 3D passes and effects

A reflection, a glow or a shadow of your own draws the scene more than once. Each time is a pass. Read this page if you write three.js code of your own next to [`@ineka/three`](./three).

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

`measure` names a pass. The [Performance window](./performance#see-what-a-pass-draws) of the editor then shows its time on the graphics card and the models it draws.

`onResize` runs before the first frame, then each time the size changes.

## Give a pass its own copies

[Levels](./three#make-far-copies-simpler) and `cull` follow the camera of the game. The camera of a mirror or of a light sees other copies, so draw that pass in `withCopies`:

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
| `inView: true`, with any of them | The copies that the camera of the game sees |

## Know where things were one frame ago

Motion blur needs the movement of each pixel. For copies, `before: true` gives the last frame to the shader:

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

A copy that was not there in the last frame gets its present values.

If a mesh without `before` uses the same material, test for it, or the mesh is blurred at random:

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

Use a `ShaderMaterial` here: three.js reads `uniformsNeedUpdate` on no other material. `getMatrixBefore` does not know bones and morph targets. Keep the last matrices of the camera yourself.

## Draw fewer pixels on a slow computer

With `adaptive`, the plugin draws fewer pixels while the graphics card is late, and more when it has time:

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

The canvas keeps its size on the page. On a screen with a pixel ratio of 1, players can notice the change in a still scene.

| Option | Default | |
| --- | --- | --- |
| `least` | `0.6` | The smallest width and height, as a part of the full size. `0.6` draws 36 % of the pixels |
| `framerate` | `60` | The aim, in frames per second |

If you draw in several passes, scale the scene alone and keep the texts at full size:

```ts
const resolution = new AdaptiveScale({ least: 0.5 })
resolution.watch(engine, (scale) => {
  sceneTarget.setSize(width * scale, height * scale)
})
```

To let the player choose, write to `engine.context.three!.maxPixelRatio` in your menu.

::: details How does it decide?
It looks at windows of 0.7 seconds.

- **Smaller** after two late windows in a row with a busy graphics card. If your script is what is slow, it notices after a second and goes back.
- **Larger**, one size at a time: after 4 seconds when the card has room, or after 10 seconds when it cannot tell. After a wrong try, it goes back within about a second and waits longer.
- **Nothing** in the first two seconds, while a game prepares its shaders.

Firefox and Safari do not tell how long the card works. There, it uses the time between two frames.
:::
