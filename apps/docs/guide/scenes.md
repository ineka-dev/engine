# Scenes

`@ineka/scene` does three things. Use only the ones you need:

- switch between the parts of a game: a menu, a level, a game over screen;
- save nodes as JSON and load them, for levels and saved games;
- create many copies of a node, with prefabs.

```sh
npm install @ineka/scene
```

There is no plugin to install.

---

## 1. Switching Scenes

A scene has a name and an `enter` function that creates it.

```ts
import { addChild, createNode, Transform } from '@ineka/engine'
import { isKeyPressed } from '@ineka/keyboard'
import { defineScene, switchScene } from '@ineka/scene'

export const menu = defineScene({
  name: 'menu',
  enter(engine) {
    addChild(engine, engine.rootNode, createNode(engine, [Transform({ x: 400 }), title()]))

    engine.addSystem('step', () => {
      if (isKeyPressed(engine, 'ENTER'))
        switchScene(engine, level, { number: 1 })
    }, { name: 'menu' })
  },
})

switchScene(engine, menu)
engine.run()
```

There is nothing to clean up. When the scene ends:

1. the function returned by `enter` is called, if there is one: use it to stop a sound or remove an element of the page;
2. the systems, `engine.on` listeners and trait hooks added in `enter` are removed;
3. every node created since the start of the scene is destroyed.

What was there before the scene stays: install your plugins, and create the nodes that live through the whole game, before the first `switchScene`. What `enter` adds later, for example after an `await` or in a callback, is not removed with the scene, except for nodes.

### Loading and Data

`load` runs first and can be async. The current scene goes on until it is done.

```ts
export const level = defineScene({
  name: 'level',
  load: async (engine, { number }: { number: number }) => (await fetch(`/levels/${number}.json`)).json(),
  enter(engine, { number }, data) {
    loadScene(engine, data)
    engine.addSystem('fixed-step', enemySystem, { name: 'enemies' })

    const music = playMusic(number)
    return () => music.stop()
  },
})
```

For a loading screen, make it a scene that switches to the next one in `enter`.

### Good to Know

- **You can call `switchScene` from anywhere**, also from a system. The switch is made between two frames.
- **Calling it on every step is fine.** While a scene loads, asking for the same one with the same data changes nothing. `getPendingScene(engine)` tells what is loading.
- **The last call wins.** If the player leaves while a level is loading, the level does not come back later.
- `switchScene` returns a promise: `true` once the scene has started, `false` when a newer switch has replaced it. It rejects when `load` or `enter` fails. When `load` fails, the current scene goes on.
- `restartScene(engine)` starts the current scene again with the same data.
- A paused engine stays paused: call `engine.resume()` in `enter` if you switch from a pause menu.
- In a test that calls `engine.step()` itself, `await` the switch first.

---

## 2. Saving and Loading

`saveScene` copies nodes as plain JSON, and `loadScene` creates them again.

```ts
import { loadScene, saveScene } from '@ineka/scene'

localStorage.setItem('save', JSON.stringify(saveScene(engine)))

const save = localStorage.getItem('save')
if (save)
  loadScene(engine, JSON.parse(save))
```

Give a node to save only this node and its descendants: `saveScene(engine, castle)`. Without one, all the nodes are saved.

`loadScene` adds nodes to the game, it does not remove the current ones: call it in the `enter` of a scene. It returns the nodes at the top, attached to the root node, or to a node that you choose with `{ parent }`.

A file looks like this. Only the values that differ from the defaults are there:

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

### What Is Saved

| | |
| --- | --- |
| Traits with a `name` | Yes. The name finds the trait again: keep it when you rename a variable |
| Numbers, booleans, strings, arrays, plain objects | Yes, exactly |
| `nodeRef()` fields | Yes. They point to the new nodes, or to nothing if the node was not saved |
| `transient` traits and fields | No |
| Class instances, such as a PixiJS object | No |

What cannot be saved is reported in the console, or to the `onWarnings` option. Mark these fields as `transient` and make them again when the trait is added:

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

Keep references to nodes in `nodeRef()` fields. In an array or an object, they are only numbers, and point to the wrong node once loaded.

### When the Game Changes

Old files still load after you add or remove fields: unknown fields are ignored, and missing ones get their default value.

A trait that nothing defines is an error. Most of the time, the file that defines it is not imported. The error lists all the problems of the data, and no node is created.

---

## 3. Prefabs

A prefab describes a node once, to create it many times.

```ts
import { Transform } from '@ineka/engine'
import { sprite } from '@ineka/pixi'
import { definePrefab, spawnPrefab } from '@ineka/scene'

const Bullet = definePrefab({
  traits: () => [Transform({ scaleX: 2 }), Velocity({ y: -500 }), sprite(bulletTexture)],
})

spawnPrefab(engine, Bullet, [Transform({ x, y })])
```

The last argument changes this copy. Fields are merged: this bullet has its own `x` and `y`, and keeps `scaleX`.

`traits` is a function, called for each copy, so that two bullets never share a sprite. It receives the engine.

`children` puts prefabs in a prefab, and `from` makes a variant:

```ts
const Gun = definePrefab({ traits: () => [Transform(), sprite(gunTexture)] })

const Tank = definePrefab({
  traits: () => [Transform(), Health({ value: 100 }), sprite(tankTexture)],
  children: [
    definePrefab({ from: Gun, traits: () => [Transform({ x: -10 })] }),
    definePrefab({ from: Gun, traits: () => [Transform({ x: 10 })] }),
  ],
})

const Boss = definePrefab({ from: Tank, traits: () => [Health({ value: 900 })] })
```

`from` also accepts a node saved with `saveScene(engine, node)`. Add in `traits` what the file cannot hold:

```ts
const Tree = definePrefab({
  from: await (await fetch('/prefabs/tree.json')).json(),
  traits: () => [sprite(treeTexture)],
})
```

A plain function that calls `createNode` is fine too. A prefab is useful for variants, changes field by field, and saved nodes.

A saved scene holds full copies of the nodes made from a prefab. Changing the prefab later does not change them.
