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

The rules of the game stay flat, seen from above: `x` and `y` of `Transform` are `x` and `z` in three.js. `@ineka/collision`, `@ineka/pointer` and `@ineka/camera` work as they do in 2D. `Transform3D` adds the height, the pitch and the roll.

| To | Use |
| --- | --- |
| Put a mesh, a group or a light on a node | `Model` |
| Draw thousands of copies in one draw call | `defineInstances` and `Instance` |
| Draw simpler copies far away, and none out of view | `levels` and `cull` of `defineInstances` |
| Find what is under the pointer | `pick` |
| Know where the end of a barrel is | `getWorldMatrix` |
| Draw a reflection, a glow, an effect | `render` of `threePlugin` |
| Draw fewer pixels on a slow computer | `adaptive` of `threePlugin`, with `AdaptiveScale` |
| Load models and images with `@ineka/assets` | `gltfLoader`, `createGltfLoader` and `textureLoader` |

`engine.context.three` holds the `renderer`, the `scene` and the `camera`. The plugin leaves alone what you add to the scene yourself.

[Read the guide](https://ineka-dev.github.io/engine/guide/three), then [3D passes and effects](https://ineka-dev.github.io/engine/guide/three-passes)
