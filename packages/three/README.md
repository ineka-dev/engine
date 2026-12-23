# @ineka/three

Draws the nodes of an [Ineka](https://github.com/ineka-dev/engine) game in 3D with [three.js](https://threejs.org).

```bash
npm install @ineka/engine @ineka/three @ineka/editor three
npm install --save-dev @types/three
```

```ts
import { editorPlugin } from '@ineka/editor'
import { addChild, createNode, Engine, Transform } from '@ineka/engine'
import { Model, threePlugin, Transform3D } from '@ineka/three'
import * as THREE from 'three'

const renderer = new THREE.WebGLRenderer({ antialias: true })
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.add(new THREE.HemisphereLight('#ffffff', '#444455', 3))
const camera = new THREE.PerspectiveCamera(40, 1, 1, 500)
camera.position.set(0, 30, 20)
camera.lookAt(0, 0, 0)

const engine = new Engine()
engine.use(threePlugin({ renderer, scene, camera, fitTo: window }))
engine.use(editorPlugin()) // F2 opens it. A release does not contain it.

function createBox(width: number, height: number, depth: number, color: string): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), new THREE.MeshLambertMaterial({ color }))
}
const tank = createNode(engine, [Transform({ x: 4, rotation: 0.5 }), Model({ object: createBox(5, 1.5, 3, '#7780a3') })])
const turret = createNode(engine, [Transform({ rotation: 0.6 }), Transform3D({ height: 1.2 }), Model({ object: createBox(3, 0.8, 1, '#ff6f61') })])
addChild(engine, tank, turret)

engine.run()
```

## Space

The rules of the game stay flat, seen from above, so `@ineka/collision`, `@ineka/pointer` and `@ineka/camera` work as they do in 2D.

| `Transform` | three.js |
| --- | --- |
| `x`, `y` | `x`, `z` |
| `rotation` | around the vertical axis, the same way as in 2D |
| `scaleX`, `scaleY` | along `x`, along `z` |

`Transform3D` adds the `height`, the `pitch`, the `roll` and the vertical scale. A node looks towards +x when its rotation is 0. glTF models look towards +z: turn them in a `THREE.Group`.

`getWorldMatrix(engine, node)` gives where a node is in three.js, with the height and the lean of its parents.

## Many copies

`defineInstances` makes a mesh that is drawn once for each node with an `Instance`, all in one draw call. Its attributes come from the fields of your own traits:

```ts
const Walk = defineTrait({ phase: 0 }, { name: 'Walk', interpolate: { phase: 'number' } })

defineInstances(engine, 'creature', {
  geometry,
  material, // its vertex shader has `attribute float aPhase;`
  capacity: 2000,
  attributes: { aPhase: [Walk, 'phase'] },
})
createNode(engine, [Transform({ x: 3, y: 8 }), Walk(), Instance({ mesh: 'creature', color: '#ff6f61' })])
```

The order of the copies changes when nodes come and go. In a shader, tell them apart with an attribute.

- `levels: [{ geometry: near, until: 22 }, { geometry: far }]`, in place of `geometry`, draws simpler copies far from the camera.
- `cull: true` leaves out the copies out of view. Their shadows stay in the picture.
- `before: true` gives the shader `instanceMatrixBefore`, and `aPhaseBefore` for `aPhase`: what each copy had in the last frame.

In `render`, `withCopies({ simpler: 1 }, draw)` draws a mirror or a shadow map with all the copies and simpler levels, and `getMatrixBefore(object)` gives the last `matrixWorld` of an object.

## Options

- `renderer`, `scene`, `camera`: yours. What you add to the scene yourself is left alone.
- `fitTo`: the window or an element. The canvas fills it, and the proportions of the camera follow.
- `maxPixelRatio`: the most pixels to draw for each one of the page, 2 by default.
- `adaptive`: give it `new AdaptiveScale()` to draw fewer pixels while the graphics card is late, and more again when it has time. `{ least: 0.6, framerate: 60 }` sets the smallest scale and the aim.
- `onResize`: called before the first frame, and when the size changes. Resize your render targets there.
- `render`: draws the frame in place of `renderer.render(scene, camera)`, for several passes. Put each one in `measure`, and the Performance window of `@ineka/editor` shows how long the graphics card works on it: `render: (delta, { measure }) => measure('shadows', drawShadows)`.

`engine.context.three` holds the `renderer`, the `scene`, the `camera` and `maxPixelRatio`. You can change the last two while the game runs.

With a pipeline of your own, `new AdaptiveScale().watch(engine, scale => …)` says how large to draw the scene, and leaves the canvas alone.

## Pointer

`pick(engine, x, y)` gives the closest node drawn at a point of the view, with where it was hit. In `@ineka/pointer`, `pointer.world` is on the ground: `engine.context.view.viewToWorld(x, y, height)` gives the point at another height.

## Files

`gltfLoader` and `textureLoader` load models and images for `@ineka/assets`. `createGltfLoader` takes a `GLTFLoader` of your own, for files that need Draco, Meshopt or KTX2.

## Tests

The traits, `defineInstances` and `getWorldMatrix` work in Node without the plugin.
