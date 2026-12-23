---
description: Draw a game with three.js, put models on nodes, draw thousands of copies, find what is under the pointer
---

# 3D

`@ineka/three` draws your nodes with [three.js](https://threejs.org), in place of `@ineka/pixi`. The rules of the game stay flat, as if you looked at a map: collisions, physics, the camera and the pointer work as they do in 2D.

<Example name="tank" region="tank" keys="Up and Down drive, Left and Right turn, the turret follows the pointer" try="set the pitch of the barrel to 0.6" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

This fits a tower defense, a racing game or a shooter seen from above. For a game where the player jumps from one roof to another, use an engine with physics in 3D.

```bash
npm install @ineka/three @ineka/editor three
npm install --save-dev @types/three
```

You create the renderer, the scene, the lights and the camera with three.js, then give them to the plugin:

```ts
import { editorPlugin } from '@ineka/editor'
import { Engine } from '@ineka/engine'
import { threePlugin } from '@ineka/three'
import * as THREE from 'three'

const renderer = new THREE.WebGLRenderer({ antialias: true })
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const sun = new THREE.DirectionalLight('#ffffff', 2.5)
sun.position.set(-6, 12, 4)
scene.add(sun, new THREE.HemisphereLight('#ffffff', '#454c68', 1.5))

const camera = new THREE.PerspectiveCamera(40, 1, 1, 100)
camera.position.set(0, 17, 11)
camera.lookAt(0, 0, 0)

const engine = new Engine()
engine.use(threePlugin({ renderer, scene, camera, fitTo: window }))
engine.use(editorPlugin()) // F2 opens it
engine.run()
```

With `fitTo`, the canvas fills the window and the proportions of the camera follow. What you add to the scene yourself stays there: the plugin only touches the objects of your nodes.

## Where things are

| In your game | In three.js |
| --- | --- |
| `x` and `y` of `Transform` | `x` and `z`, on the ground |
| `rotation` | Around the vertical axis |
| `scaleX` and `scaleY` | Along `x` and along `z` |
| `height` of `Transform3D` | `y`, up |

A node with a rotation of `0` looks towards +x. `Transform3D` is optional. Give it to a node that is above the ground, or that leans:

```ts
const drone = createNode(engine, [
  Transform({ x: 4, y: 2 }),
  Transform3D({ height: 3, pitch: 0.2 }), // Lifts its front
  Model({ object: createDrone() }),
])
```

A child follows its parent in 3D too. In the example, the turret is a child of the tank and the barrel is a child of the turret, so the system only turns the turret.

Choose a unit and keep it: 1 for one meter works well. Collisions have no preference, and lights and shadows of three.js are easier to set with small numbers.

## Put a model on a node

`Model` takes any object of three.js: a `Mesh`, a `Group`, a light. Load files with [`@ineka/assets`](./assets):

```ts
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { assetsPlugin, getAsset, loadAssets } from '@ineka/assets'
import { gltfLoader, Model } from '@ineka/three'

engine.use(assetsPlugin({ loaders: [gltfLoader] }))
await loadAssets(engine, { mech: 'mech.glb' })

function createMech(x: number, y: number): NodeId {
  const model = getAsset<GLTF>(engine, 'mech').scene.clone()
  model.rotation.y = Math.PI / 2
  return createNode(engine, [
    Transform({ x, y }),
    Model({ object: new THREE.Group().add(model) }),
  ])
}
```

A glTF file looks towards +z, which is why this code turns it by a quarter of a turn. The plugin sets the position and the rotation of the group, so turn the model inside it.

::: tip The model does not show
Look for a light first: without one, most materials are black. Then compare the size of the model with the distance of the camera. A file made in centimeters is 100 times too big.
:::

## Draw thousands of copies

Each `Model` is at least one order to the graphics card. For grass, bullets or a crowd, describe the mesh once and give an `Instance` to each node:

```ts
import { defineInstances, Instance } from '@ineka/three'

defineInstances(engine, 'creature', { geometry, material, capacity: 2000 })

createNode(engine, [
  Transform({ x: 3, y: 8 }),
  Instance({ mesh: 'creature', color: '#ff6f61' }),
])
```

All the nodes with the same `mesh` leave in one order. For 2,500 of them, the plugin works for 0.23 ms per frame on a Ryzen 7 7800X3D.

A shader can read the fields of your traits. This one makes each creature walk at its own rhythm:

```ts
const Walk = defineTrait({ phase: 0 }, {
  name: 'Walk',
  interpolate: { phase: 'number' },
})

defineInstances(engine, 'creature', {
  geometry,
  material, // Its vertex shader has "attribute float aPhase;"
  attributes: { aPhase: [Walk, 'phase'] },
})
```

[`interpolate`](./advanced-traits#make-a-field-smooth) makes `phase` smooth on a fast screen, like a position.

::: details Rules for the shader
- One field gives a `float`, and two to four fields give a `vec2`, a `vec3` or a `vec4`: `aLife: [Health, 'value', 'max']`.
- A node without the trait gives `0`.
- The plugin packs the copies again at each frame. `gl_InstanceID` can point to another node in the next frame, so use an attribute to tell them apart.
- `color` arrives in `instanceColor`. For a color that changes at each frame, use an attribute: the plugin compares the text of each color, and sends all of them when one is different.
- The plugin sends every copy, also the ones out of view. Give what is far away `visible: false`, or destroy it.

Source: [`instances.ts`](https://github.com/ineka-dev/engine/blob/main/packages/three/src/instances.ts).
:::

## Find what is under the pointer

With [`@ineka/pointer`](./input), `pointer.world` is the point of the ground under the pointer. The turret of the example aims there.

`pick` finds the node that the player sees at this place. It looks at the triangles, so it finds a tower by its top:

```ts
import { pick } from '@ineka/three'

const pointer = getPointer(engine)
if (pointer && isPointerPressed(engine)) {
  const hit = pick(engine, pointer.view.x, pointer.view.y, {
    where: node => hasTrait(engine, node, Tower),
  })
  if (hit)
    selectTower(hit.node)
}
```

`hit` also has the `x`, the `y` and the `height` of the point. With `where`, `pick` ignores the other nodes and finds what is behind them.

To aim at something that flies, ask for the point at its height: `engine.context.view.viewToWorld(pointer.view.x, pointer.view.y, 3)`.

## Move the camera

A [`Camera`](./camera) node works: it follows a target, zooms, turns and shakes. The plugin keeps the distance and the angle that you gave to the camera of three.js.

To move it yourself, write a system that runs before the drawing:

```ts
engine.addSystem('render', (engine) => {
  const { worldX, worldY } = engine.get(Transform).data
  camera.position.set(worldX[tank], 17, worldY[tank] + 11)
}, { name: 'follow', before: 'three' })
```

## Draw in several passes

For a reflection, a glow or an `EffectComposer`, draw the frame yourself with `render`:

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

`measure` gives a name to a pass. The Performance window of the [editor](./editor) then shows how long the graphics card works on it. When nobody measures, it only draws.

`onResize` runs before the first frame, then each time the size changes.

## Keep it fast

A 3D game waits for the graphics card more often than for your systems. Test on a laptop without a graphics card, and see [Draw less in 3D](./performance#draw-less-in-3d). With the `adaptive` option, the plugin [lowers the number of pixels](./performance#let-the-plugin-choose-the-number-of-pixels) on a computer that is too slow.

::: details What the plugin does at each frame
The `three` system runs at the end of the `render` phase:

1. follows the size of the window, and calls `onResize` if it has changed
2. puts each `Model` in the object of its closest parent that has one, or in the scene, and copies its place
3. computes the matrix of each `Instance`, and copies it with the color and the attributes to one array for each mesh
4. applies the `Camera` node
5. updates the matrices of the scene once, then calls `render`

The passes of `render` use these matrices again. If you move an object between two passes, call its `updateMatrixWorld()`.

At that moment, `Transform` and `Transform3D` hold the smooth position between two fixed steps. In your rules, `getWorldMatrix(engine, node)` gives the exact place of a node in 3D, such as the end of a barrel. It works in Node.js too, without the plugin, so your [tests](./testing) can use it.

The plugin also accepts a `WebGPURenderer`: call `await renderer.init()` before `engine.run()`. We only tested it with `forceWebGL: true`. In WebGPU, the editor cannot measure the graphics card.

Source: [`plugin.ts`](https://github.com/ineka-dev/engine/blob/main/packages/three/src/plugin.ts).
:::
