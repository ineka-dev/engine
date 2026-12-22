# @ineka/scene

Saves and loads nodes, makes copies of them, and switches between the parts of a game, for [Ineka Engine](https://github.com/ineka-dev/engine).

```sh
npm install @ineka/scene
```

There is nothing to add to the engine: these are plain functions.

## Example

```ts
import { Transform } from '@ineka/engine'
import { definePrefab, defineScene, loadScene, spawnPrefab, switchScene } from '@ineka/scene'
import { Health } from './traits/Health'

const Enemy = definePrefab({ traits: () => [Transform(), Health({ value: 3 })] })

const level = defineScene({
  name: 'level',
  load: async (engine, { number }: { number: number }) => (await fetch(`/levels/${number}.json`)).json(),
  enter(engine, { number }, data) {
    loadScene(engine, data)
    for (let i = 0; i < number; i++)
      spawnPrefab(engine, Enemy, [Transform({ x: 100 * i })])
  },
})

switchScene(engine, level, { number: 1 })
```

## Functions

| Function | |
| --- | --- |
| `saveScene(engine, root?, { onWarnings })` | Copies a node and its descendants as plain JSON, or the whole game |
| `loadScene(engine, data, { parent })` | Creates the saved nodes, and returns the ones at the top |
| `definePrefab({ from, traits, children })` | Describes a node to create many times, from code, a saved node or another prefab |
| `spawnPrefab(engine, prefab, traits?, { parent })` | Creates one, with some changes |
| `defineScene({ name, load, enter })` | Describes a part of the game |
| `switchScene(engine, scene, data)` | Ends the current scene and starts another one |
| `restartScene(engine)` | Starts the current scene again |
| `getScene(engine)` | The current scene, or `null` |

Without `parent`, new nodes are attached to the root node.

[Read the guide](https://ineka-dev.github.io/engine/guide/scenes)
