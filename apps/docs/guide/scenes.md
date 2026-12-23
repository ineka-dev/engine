---
description: Menus and levels, what a scene cleans up, saving nodes as JSON, prefabs and their variants
---

# Scenes

A scene is one part of your game: a menu, a level, a game over screen. `@ineka/scene` switches between them and cleans up after each one. It also saves nodes as JSON, and makes copies of a node with prefabs.

```bash
npm install @ineka/scene
```

There is no plugin to add to the engine.

## Switch between scenes

A scene has a name and an `enter` function that creates it. `switchScene` ends the current scene and starts another one:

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

You can call `switchScene` from anywhere, also from a system. The switch happens between two frames, and the last call wins.

`restartScene(engine)` starts the current scene again with the same data. This is the level of [Breakout](./tutorial), which starts again when the player has no life or no brick left:

<Example name="breakout" region="level" game="false" />

::: tip One of the scenes "implicitly has type 'any'"
TypeScript says this when two scenes open each other. Move one of the calls to a function with a return type: `function openMenu(engine: Engine): void`.
:::

### What the engine cleans up

When a scene ends, the engine:

1. calls the function that `enter` returned, if there is one;
2. removes the systems, the `engine.on` listeners and the trait hooks added in `enter`;
3. destroys each node created since the start of the scene.

Return a function to stop what the engine does not know, such as a sound or an element of the page:

```ts
const level = defineScene({
  name: 'level',
  enter(engine) {
    const music = playMusic()
    return () => music.stop()
  },
})
```

What was there before the scene stays. Install your plugins, and create the nodes that live through the whole game, before the first `switchScene`.

::: warning A system from the last scene still runs
You added it after an `await`, or in a callback. The engine only removes the systems and listeners that `enter` adds while it runs. Get your data in `load`, then add everything in `enter`. Nodes are the exception: the engine destroys them whenever you created them.
:::

### Give data to a scene

The second parameter of `enter` is the data of the scene. Write its type, and TypeScript checks each `switchScene`:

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

`load` runs before `enter`, which receives what it returns. The current scene goes on in the meantime.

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
- **A system can call `switchScene` at each step**, for example while the player stands on a door. As long as the same scene loads with the same data, the other calls change nothing. `getPendingScene(engine)` tells you what is loading.
- **From a [pause menu](./menus)**, call `engine.resume()` in the `enter` of the new scene. A paused engine stays paused.

`switchScene` returns a promise. It gives `true` once the scene has started, or `false` if a newer switch has replaced it. It rejects when `load` or `enter` fails. After an error in `load`, the current scene goes on. In a [test](./testing) that calls `engine.step()` itself, `await` the switch first.

::: details What the engine does during a switch
The engine waits for the end of the running frame, then for `load`. If no newer call has replaced this one, it ends the current scene and calls `enter`, without a pause between the two: the player never sees an empty frame.

Inside, a scene is a [plugin](./plugins): `enter` is its `install`. A plugin that you install in `enter` is not part of the scene, and stays when it ends.

The engine knows the nodes of a scene by difference. It keeps a reference to each node that was there before, and destroys the others at the end. You can then create nodes from anywhere without telling a scene about it. The price is a loop over all the nodes at each end of the scene.

If `enter` throws, the engine removes what it had already made, and `getScene(engine)` returns `null`. The source is in [`switch.ts`](https://github.com/ineka-dev/engine/blob/main/packages/scene/src/switch.ts).
:::

## Save and load nodes

`saveScene` copies a node and its descendants as plain JSON, and `loadScene` creates them again. Use them for a level that you made in the [editor](./editor), or for what the player has built:

```ts
import { loadScene, saveScene } from '@ineka/scene'

const save = JSON.stringify(saveScene(engine, garden))

// Later: replace the garden by the saved one.
destroyNode(engine, garden)
garden = loadScene(engine, JSON.parse(save))[0]
```

Without a node, `saveScene` saves the whole game. `loadScene` leaves the nodes that are already there, and returns the new ones that are at the top. They are attached to the root node, or to the one you choose with `{ parent }`.

A file only holds the values that differ from the defaults, so you can read it and write one by hand:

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

To keep the score, the level reached and the options of the player, see [Save the progress](./saving).

### Know what is saved

| | |
| --- | --- |
| Traits with a `name` | Yes. The name finds the trait again: keep it when you rename a variable |
| Numbers, booleans, strings, arrays, plain objects | Yes |
| `nodeRef()` fields | Yes. They point to the new nodes, or to nothing if you did not save the node |
| `transient` traits and fields | No |
| Class instances, such as a PixiJS object | No |

The console lists what could not be saved. Use the `onWarnings` option to receive the list yourself.

Nodes get new numbers when you load them. Keep a node in a [`nodeRef()` field](./advanced-traits#references-to-nodes), which follows the change. In an array or an object, it is a plain number and points to something else.

`Sprite`, `Shape` and `Text` from [`@ineka/pixi`](./rendering) can be saved. If a trait of yours holds an object, mark the field as [`transient`](./advanced-traits#keep-some-fields-out-of-saved-games) and make the object again when the engine adds the trait.

### Load files from an older version

You can add and remove fields. A missing field gets its default value. An unknown one is ignored, with a warning in the console.

A trait that nothing defines is an error: `Unknown trait Turret: import the package or the file that defines it`. Most of the time, your game does not import that file yet. If you have renamed the trait, change the name in the data before you load it. `loadScene` checks all the data first, and creates no node when something is wrong.

::: details How a reference survives, and what the file leaves out
In memory, a reference is one number: the generation of the node times 2^24, plus its index. It means nothing in another game. While it saves, the engine notes each reference. At the end, it gives a small `id` to the nodes that something refers to, and to no others. In the file above, `"target": 1` is the child with `"id": 1`.

`loadScene` first creates all the nodes without traits, then adds the traits. A node can refer to one that comes later in the file, and two nodes to each other.

- **`"Velocity": null`** means that you removed this trait. A `Body` adds a `Velocity`, and loading would bring it back.
- **Numbers are short.** Most fields are 32-bit numbers, and 0.1 would come out as `0.10000000149011612`. The engine writes `0.1` when both give the same 32 bits.
- **Default values are not in the file.** If you change a default, the nodes of old files change too.

Saving 5000 nodes with two traits takes 4 ms on a desktop computer, for 350 KB of JSON. Loading them takes about 30 ms, so do it when a scene starts. The source is in [`save.ts`](https://github.com/ineka-dev/engine/blob/main/packages/scene/src/save.ts) and [`template.ts`](https://github.com/ineka-dev/engine/blob/main/packages/scene/src/template.ts).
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

The last argument changes this copy, field by field: the boss gets its own place, and keeps its scale. Add `{ parent }` after it to attach the copy to a node.

| Option of `definePrefab` | |
| --- | --- |
| `traits` | A function that makes the traits. `spawnPrefab` calls it for each copy, so two tanks never share an object |
| `children` | Prefabs to attach to the node, after the children of `from` |
| `from` | What to start from: another prefab, or a node saved with `saveScene(engine, node)` |

A saved scene holds full copies of the nodes made from a prefab. If you change the prefab later, they stay as they were.

### Prefab or function?

| You want | Use |
| --- | --- |
| One kind of bullet, or thousands of nodes per second | A function that calls `createNode` |
| Variants, or changes to a few fields of a copy | A prefab |
| Copies of a node that you saved | A prefab with `from` |

A copy of a node with two traits takes 3.3 µs with `spawnPrefab`, and 0.8 µs with `createNode`.
