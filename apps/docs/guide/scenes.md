---
description: Menus and levels, what a scene cleans up, saving nodes as JSON, prefabs
---

# Scenes

A scene is one part of your game: a menu, a level, a game over screen. `@ineka/scene` switches between them and cleans up after each one. It also saves nodes as JSON, and makes many copies of a node with prefabs.

<Example name="scenes-switch" keys="Enter starts, then hit Space as fast as you can" touch="Space Enter" />

```bash
npm install @ineka/scene
```

You have no plugin to install.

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

You can call `switchScene` from anywhere, also from a system. The switch happens between two frames. If several calls come before that, the last one wins.

`restartScene(engine)` starts the current scene again with the same data. If the player touches two enemies in one step, both calls ask for the same restart, and the scene starts once.

::: tip Two scenes that open each other
When the menu opens the level and the level opens the menu, TypeScript can say that one of them "implicitly has type 'any'". Move one of the calls to a function with a return type: `function openMenu(engine: Engine): void`.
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
The engine only removes the systems and listeners that `enter` adds while it runs. After an `await` or in a callback, it is too late: get your data in `load`, then add everything in `enter`. Nodes are the exception, and the engine destroys them whenever you created them.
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

- **For a loading screen**, make it a scene that switches to the next one in `enter`.
- **A system can call `switchScene` at each step**, for example while the player stands on a door. As long as the same scene loads with the same data, the other calls change nothing. `getPendingScene(engine)` tells you what is loading.
- **If the player leaves while a level loads**, the level does not come back later.

`switchScene` returns a promise. It gives `true` once the scene has started, or `false` if a newer switch has replaced it. It rejects when `load` or `enter` fails. After an error in `load`, the current scene goes on.

::: tip The new scene does not move
A paused engine stays paused. If you switch from a [pause menu](./menus), call `engine.resume()` in `enter`.
:::

In a [test](./testing) that calls `engine.step()` itself, `await` the switch first.

## Save and load nodes

`saveScene` copies nodes as plain JSON, and `loadScene` creates them again.

<Example name="scenes-save" region="save" keys="Click to plant flowers. S saves the garden, L goes back to the save" touch="KeyS KeyL" />

`saveScene(engine, garden)` saves this node and its descendants. Without a node, it saves the whole game.

`loadScene` adds nodes to the game and leaves the current ones, so this garden destroys the old one first. In a level, call it in the `enter` of a scene. It returns the nodes at the top. They are attached to the root node, or to the one you choose with `{ parent }`.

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

The console lists what could not be saved, after `The scene was saved, except for:`. Use the `onWarnings` option to receive the list yourself.

`Sprite`, `Shape` and `Text` from [`@ineka/pixi`](./rendering) only hold numbers and strings, so you can save them. If a trait of yours holds an object, mark the field as `transient` and make the object again when the engine adds the trait:

```ts
export const Skin = defineTrait({
  color: 0xFF0000,
  graphics: null as Graphics | null,
}, { name: 'Skin', transient: ['graphics'] })

engine.get(Skin).onAdd((id) => {
  const { color, graphics } = engine.get(Skin).data
  graphics[id] = new Graphics().circle(0, 0, 8).fill(color[id])
})
```

::: warning A turret aims at the wrong node after loading
Nodes get new numbers when you load them. Keep a node in a [`nodeRef()` field](./advanced-traits#references-to-nodes), which follows the change. In an array or an object, it is a plain number and points to something else.
:::

### Load files from an older version

You can add and remove fields. A missing field gets its default value. An unknown one is ignored, with a warning in the console.

A trait that nothing defines is an error: `Unknown trait Turret: import the package or the file that defines it`. Most of the time, your game does not import that file yet. The error lists all the problems of the data, and `loadScene` creates no node.

## Make many copies with a prefab

A prefab describes a node once. `spawnPrefab` creates a copy, with its children.

<Example name="scenes-prefabs" region="prefabs" keys="The red boss is a variant of the blue tank" />

```ts
spawnPrefab(engine, Tank, [Transform({ y: 60 })])
```

The last argument changes this copy, field by field: the tank gets its own `y`, and keeps the `x` of the prefab. Add `{ parent }` after it to attach the copy to a node.

| Option of `definePrefab` | |
| --- | --- |
| `traits` | A function that makes the traits. `spawnPrefab` calls it for each copy, so two tanks never share an object. It receives the engine |
| `children` | Prefabs to attach to the node |
| `from` | What to start from: another prefab, or a node saved with `saveScene(engine, node)` |

With `from`, the fields in `traits` replace the ones of the original, and `children` come after its children. This is how the boss gets three guns.

From a file, add in `traits` what JSON cannot hold:

```ts
import { sprite } from '@ineka/pixi'

const Tree = definePrefab({
  from: await (await fetch('/prefabs/tree.json')).json(),
  traits: () => [sprite(treeTexture)],
})
```

A saved scene holds full copies of the nodes made from a prefab. If you change the prefab later, they stay as they were.

### Prefab or function?

| You want | Use |
| --- | --- |
| One kind of bullet | A function that calls `createNode` |
| Variants, or changes to a few fields of a copy | A prefab |
| Copies of a node that you saved | A prefab with `from` |
