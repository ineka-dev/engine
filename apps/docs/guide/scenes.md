---
description: Menus and levels, what a scene cleans up, saving nodes as JSON, prefabs and their variants
---

# Scenes

A scene is one part of your game: a menu, a level, a game over screen. `@ineka/scene` switches between them and cleans up after each one. It also saves nodes as JSON and makes copies with prefabs.

```bash
npm install @ineka/scene
```

## Switch between scenes

A scene has a name and an `enter` function that creates it:

```ts
import type { Engine } from '@ineka/engine'
import { createNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Text } from '@ineka/pixi'
import { defineScene, switchScene } from '@ineka/scene'

export const menu = defineScene({
  name: 'menu',
  enter(engine) {
    createNode(engine, [Transform({ x: 320, y: 180 }), Text({ text: 'Press Enter' })])

    engine.addSystem('step', () => {
      if (isKeyPressed(engine, 'ENTER'))
        switchScene(engine, level, { number: 1 })
    }, { name: 'menu' })
  },
})

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin())
  switchScene(engine, menu)
}
```

You can call `switchScene` from anywhere. The switch happens between two frames, and the last call wins. `restartScene(engine)` starts the current scene again with the same data. [Breakout](./tutorial) does this when no life or no brick is left.

::: tip "implicitly has type 'any'"
TypeScript says this when two scenes open each other. Move one of the calls to a function with a return type: `function openMenu(engine: Engine): void`.
:::

### What the engine cleans up

When a scene ends, the engine calls the function that `enter` returned. Then it removes the systems, listeners and hooks added in `enter`, and destroys each node created since the start of the scene.

Return a function to stop what the engine does not know:

```ts
const level = defineScene({
  name: 'level',
  enter(engine) {
    const music = playMusic()
    return () => music.stop()
  },
})
```

What was there before the scene stays. A plugin that you install in `enter` stays too, so install your plugins before the first `switchScene`.

::: warning A system from the last scene still runs
You added it after an `await`, or in a callback. Get your data in `load`, then add your systems while `enter` runs.
:::

### Give data to a scene

Write the type of the second parameter of `enter`, and TypeScript checks each `switchScene`:

```ts
const gameOver = defineScene({
  name: 'game over',
  enter(engine, { score }: { score: number }) {
    createNode(engine, [Transform({ x: 320, y: 180 }), Text({ text: `Score: ${score}` })])
  },
})

switchScene(engine, gameOver, { score: 12 })
```

### Load something first

`enter` receives what `load` returns. The current scene goes on in the meantime:

```ts
export const level = defineScene({
  name: 'level',
  async load(engine, { number }: { number: number }) {
    const response = await fetch(`/levels/${number}.json`)
    return response.json()
  },
  enter(engine, { number }, data) {
    loadScene(engine, data)
    engine.addSystem('fixed-step', enemySystem, { name: 'enemies' })
  },
})
```

- **For a loading screen**, make a scene that switches to the next one in its `enter`.
- **A system can call `switchScene` at each step**, for example while the player stands on a door. The same scene with the same data loads once.
- **From a [pause menu](./menus)**, call `engine.resume()` in the `enter` of the new scene.

`switchScene` returns a promise: `true` once the scene has started, `false` if a newer switch has replaced it. It rejects when `load` or `enter` fails. After an error in `load`, the current scene goes on.

## Save and load nodes

`saveScene` copies a node and its descendants as JSON, and `loadScene` creates them again:

```ts
import { loadScene, saveScene } from '@ineka/scene'

const save = JSON.stringify(saveScene(engine, garden))

// Later: replace the garden by the saved one.
destroyNode(engine, garden)
garden = loadScene(engine, JSON.parse(save))[0]
```

Without a node, `saveScene` saves the whole game. `loadScene` returns the new nodes that are at the top. Attach them to a node with `{ parent }`.

A file holds the values that differ from the defaults, so you can write one by hand:

```json
{
  "version": 1,
  "nodes": [
    {
      "traits": { "Transform": { "x": 120, "y": 40 }, "Turret": { "target": 1 } },
      "children": [
        { "traits": { "Transform": { "x": 8 } }, "id": 1 }
      ]
    }
  ]
}
```

For the score, the level reached and the options of the player, see [Save the progress](./saving).

### Know what is saved

| | |
| --- | --- |
| Traits with a `name` | Yes. Keep the name when you rename a variable |
| Numbers, booleans, strings, arrays, plain objects | Yes |
| `nodeRef()` fields | Yes. They point to the new nodes, or to nothing if you did not save the node |
| [`transient`](./advanced-traits#leave-fields-out-of-saved-games) traits and fields | No |
| Class instances, such as a PixiJS object | No |

The console lists what could not be saved, or your `onWarnings` option receives the list.

Nodes get new numbers when you load them. Keep a node in a [`nodeRef()` field](./advanced-traits#references-to-nodes), which follows the change.

For nodes in a list or a map of your own, save with `keepIds` and translate the numbers with `onNode`:

```ts
const save = { scene: saveScene(engine, engine.rootNode, { keepIds: true }), squad }

// Later:
const nodes = new Map<number, NodeId>()
loadScene(engine, save.scene, { onNode: (node, savedId) => nodes.set(savedId, node) })
squad = save.squad.map(id => nodes.get(id)!)
```

### Load files from an older version

You can add and remove fields: a missing one gets its default value, and the console warns about an unknown one.

An unknown trait is an error: `Unknown trait Turret: import the package or the file that defines it`. If you have renamed it, change the name in the data before you load it. When something is wrong, `loadScene` creates no node.

::: details What does the file leave out?
- **Default values.** If you change a default, the nodes of old files change too.
- **IDs that nobody uses.** A node gets an `id` when a reference points to it, or with `keepIds`.

`"Velocity": null` means that you removed this trait. A `Body` adds a `Velocity`, and loading would bring it back.

Saving 5,000 nodes with two traits takes 4 ms on a desktop computer, for 350 kB of JSON. Loading them takes about 30 ms.
:::

## Make many copies with a prefab

A prefab describes a node and its children once. `spawnPrefab` creates a copy:

```ts
import { definePrefab, spawnPrefab } from '@ineka/scene'

const Gun = definePrefab({
  traits: () => [Transform({ x: 20 }), Shape({ width: 30, height: 6 })],
})
const Tank = definePrefab({
  traits: () => [Transform(), Shape({ width: 44, height: 34 }), Health({ value: 100 })],
  children: [Gun],
})

// The same tank with its gun, twice as big, and harder to destroy.
const Boss = definePrefab({
  from: Tank,
  traits: () => [Transform({ scaleX: 2, scaleY: 2 }), Health({ value: 900 })],
})

spawnPrefab(engine, Boss, [Transform({ x: 300, y: 60 })])
```

The last argument changes this copy, field by field: the boss gets its own place and keeps its scale. Add `{ parent }` after it to attach the copy to a node.

| Option of `definePrefab` | |
| --- | --- |
| `traits` | A function that makes the traits, called for each copy |
| `children` | Prefabs to attach to the node, after the children of `from` |
| `from` | Another prefab, or a node saved with `saveScene(engine, node)` |

For one kind of bullet, a function that calls `createNode` is enough, and faster: 0.8 µs for a node with two traits, where `spawnPrefab` takes 3.3 µs.
