---
description: Draw a game with three.js, put models on nodes, draw thousands of copies, find what is under the pointer
---

# 3D

`@ineka/three` draws your nodes with [three.js](https://threejs.org). The rules of the game stay flat, like a map: collisions, physics, the camera and the pointer work as they do in 2D.

<Example name="tank" region="tank" keys="Up and Down drive, Left and Right turn, the turret follows the pointer" try="set the pitch of the barrel to 0.6" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

This suits a tower defense, a racing game or a shooter seen from above. If your player jumps from roof to roof, use an engine with 3D physics.

```bash
npm install @ineka/three three
npm install --save-dev @types/three
```

You create the renderer, the scene, the lights and the camera, then give them to the plugin:

```ts
import { Engine } from '@ineka/engine'
import { threePlugin } from '@ineka/three'
import * as THREE from 'three'

const renderer = new THREE.WebGLRenderer({ antialias: true })
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const sun = new THREE.DirectionalLight('#ffffff', 2.5)
sun.position.set(-6, 12, 4)
scene.add(sun, new THREE.HemisphereLight('#ffffff', '#b9bcc3', 1.6))

const camera = new THREE.PerspectiveCamera(40, 1, 1, 100)
camera.position.set(0, 17, 11)
camera.lookAt(0, 0, 0)

const engine = new Engine()
engine.use(threePlugin({ renderer, scene, camera, fitTo: window }))
engine.run()
```

What you add to the scene yourself stays there. The plugin touches the objects of your nodes, and nothing else.

## Where things are

| In your game | In three.js |
| --- | --- |
| `x` and `y` of `Transform` | `x` and `z`, on the ground |
| `rotation` | Around the vertical axis. `0` looks towards +x |
| `scaleX` and `scaleY` | Along `x` and along `z` |
| `height` of `Transform3D` | `y`, up |

Add `Transform3D` to a node that leaves the ground or leans:

```ts
const drone = createNode(engine, [
  Transform({ x: 4, y: 2 }),
  Transform3D({ height: 3, pitch: 0.2 }), // Lifts its front
  Model({ object: createDrone() }),
])
```

A child follows its parent in 3D too. In the example, the barrel is a child of the turret, and the turret is a child of the tank.

Use 1 for one meter, and tell [collisions](./collision) about it. They expect pixels by default, and would let your characters stop 5 cm inside the walls:

```ts
engine.use(collisionPlugin({ unitsPerMeter: 1 }))
```

## Put a model on a node

`Model` takes any three.js object. Load files with [`@ineka/assets`](./assets):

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

A glTF file looks towards +z, so this code turns the model inside its group. The plugin places the group.

::: tip The model does not show
Look for a light first: without one, most materials are black. Then compare the size of the model with the distance of the camera. A file made in centimeters is 100 times too big.
:::

## Draw thousands of copies

For grass, bullets or a crowd, describe the mesh once and give an `Instance` to each node. Nodes with the same `mesh` go to the graphics card in one order:

```ts
import { defineInstances, Instance } from '@ineka/three'

defineInstances(engine, 'creature', { geometry, material, capacity: 2000 })

createNode(engine, [
  Transform({ x: 3, y: 8 }),
  Instance({ mesh: 'creature', color: '#e9525c' }),
])
```

For 2,500 nodes, the plugin works for 0.26 ms per frame on a Ryzen 7 7800X3D.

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

[`interpolate`](./advanced-traits#make-a-field-smooth) makes `phase` smooth on a fast screen.

::: details Rules for the shader
- One field gives a `float`. Two to four fields give a `vec2`, a `vec3` or a `vec4`: `aLife: [Health, 'value', 'max']`.
- A node without the trait gives `0`.
- `gl_InstanceID` can point to another node in the next frame. Use an attribute to tell copies apart.
- For a color that changes at each frame, use an attribute. `color` is slower: when one changes, the plugin sends them all.
- WebGL gives a shader 16 places for attributes. The matrix of the copy takes 4, its color 1, and `position`, `normal` and `uv` 1 each.
:::

### Make far copies simpler

Replace `geometry` with `levels`, the closest one first:

```ts
const trees = defineInstances(engine, 'tree', {
  levels: [
    { geometry: near, until: 22 },
    { geometry: middle, until: 50 },
    { geometry: far },
  ],
  material,
  cull: true,
})
trees.castShadow = true
```

`until` is the distance to the camera. `cull: true` skips the copies that the camera does not see, and keeps their shadows. If your shader moves vertices out of the geometry, add a margin: `cull: { margin: 3 }`.

With 2,500 copies of a shape with 1,728 triangles, we went from 4.3 million triangles to 48,000. The plugin works 0.15 ms longer for it.

::: details Rules for the levels
- Each level in view is one order to the graphics card.
- `defineInstances` returns the mesh of the closest level. The others follow its shadows, layers, material and order.
- A level can have its own `material`, for example without a normal map.
- With `until` on the last level, the plugin does not draw what is farther.
- A copy that comes back changes level at 90 % of the distance, so it does not flicker around the limit.
- A shadow map uses the same levels as the picture. For cheaper shadows, draw them [in a pass of your own](./three-passes#give-a-pass-its-own-copies).
:::

## Find what is under the pointer

With [`@ineka/pointer`](./input), `pointer.world` is the point of the ground under the pointer. `pick` finds the node that the player sees there, also by the top of a tower:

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

`hit` also has the `x`, the `y` and the `height` of the point. To aim at something that flies, ask for the point at its height: `engine.context.view.viewToWorld(pointer.view.x, pointer.view.y, 3)`.

## Move the camera

A [`Camera`](./camera) node follows a target, zooms, turns and shakes. It keeps the distance and the angle that you gave to the three.js camera.

To move that camera yourself, run before the drawing:

```ts
engine.addSystem('render', (engine) => {
  const { worldX, worldY } = engine.get(Transform).data
  camera.position.set(worldX[tank], 17, worldY[tank] + 11)
}, { name: 'follow', before: 'three' })
```

## Keep it fast

Test on a laptop without a graphics card. Then read [Draw less in 3D](./performance#draw-less-in-3d), or let the plugin [draw fewer pixels](./three-passes#draw-fewer-pixels-on-a-slow-computer). For a mirror or a glow, see [3D passes and effects](./three-passes).

::: details What does the plugin do at each frame?
The `three` system runs at the end of the `render` phase:

1. It follows the size of the window.
2. It places each `Model` in its closest parent that has one, or in the scene.
3. It applies the `Camera` node.
4. It copies the matrix, the color and the attributes of each `Instance` to one array per mesh.
5. It updates the matrices of the scene once, then calls `render`.

If you move an object between two passes, call its `updateMatrixWorld()`.

In your rules, `getWorldMatrix(engine, node)` gives the exact place of a node in 3D, such as the end of a barrel. It works without the plugin, so your [tests](./testing) can use it.

The plugin accepts a `WebGPURenderer`: call `await renderer.init()` before `engine.run()`. We tested it with `forceWebGL: true` only.
:::
