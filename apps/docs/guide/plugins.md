---
description: Group systems, traits and shared data in a plugin, with typed context, dependencies and clean-up
---

# Writing a plugin

A plugin adds something to a game with one line, and removes it with another one. It is an object with an `id` and an `install` function. The official packages are plugins, and yours work the same way.

This page builds a wind that pushes the nodes that have a sail. A game uses it like this:

```ts
engine.use(collisionPlugin())
engine.use(physicsPlugin())
engine.use(windPlugin({ x: 200 }))

createNode(engine, [Transform({ x: 100, y: 200 }), Body(), Sail({ size: 2 })])
```

## Start with a system

The smallest plugin adds one system. This wind always blows to the right:

```ts
import type { Plugin } from '@ineka/engine'
import { defineSystem, defineTrait } from '@ineka/engine'
import { applyForce } from '@ineka/physics'

/** What the wind can push. A bigger sail catches more of it. */
export const Sail = defineTrait({ size: 1 }, { name: 'Sail', plugin: 'wind' })

const windSystem = defineSystem([Sail], (engine, delta, id, sail) => {
  applyForce(engine, id, 200 * sail.data.size[id], 0)
})

export function windPlugin(): Plugin {
  return {
    id: 'wind',
    install(engine) {
      engine.addSystem('fixed-step', windSystem, { name: 'wind', before: 'collision' })
    },
  }
}
```

Write a function that returns the plugin, even without options. You can then add some later without changing the games that use it.

Name your systems. Others can then put theirs `before: 'wind'` or `after: 'wind'`, see [Decide which system runs first](./queries#decide-which-system-runs-first).

`plugin: 'wind'` in the trait lets [tests and agents](./agents) report a `Sail` in a game that has no wind.

## Share data in the context

`engine.context` holds what a plugin lets the game read or change. Put the wind there, and the system reads it at each step:

```ts
const windSystem = defineSystem([Sail], (engine, delta, id, sail) => {
  const { x, y } = engine.context.wind!
  applyForce(engine, id, x * sail.data.size[id], y * sail.data.size[id])
})
```

Declare the key for TypeScript, next to the plugin. Each game that imports your package then gets the type:

```ts
import type { Point } from '@ineka/engine'

declare module '@ineka/engine' {
  interface EngineContext {
    /** How hard the wind blows. Change `x` and `y` at any time. */
    wind?: Point
  }
}
```

Keep the `?`: a game without your plugin has no wind, and TypeScript then asks to check.

Do not store the wind in a variable of the module. Two engines would share it, and so would two [tests](./testing).

## Clean up

`engine.uninstall('wind')` removes the plugin. The engine undoes most of what `install` did:

| Undone for you | Undone by you |
| --- | --- |
| Systems from `engine.addSystem` | Keys of `engine.context`, `engine.inputs` and `engine.debugLayers` |
| Listeners from `engine.on` | Listeners on the page, such as `window.addEventListener` |
| Trait hooks: `onAdd` and `onRemove` | Timers and requests |
| [Commands](./editor#your-own-commands) from `addCommand` | Elements that you added to the page |

Return a function from `install` for the second column. This is the whole plugin:

```ts
export function windPlugin({ x = 0, y = 0 }: Partial<Point> = {}): Plugin {
  return {
    id: 'wind',
    requires: ['physics'],
    install(engine) {
      const wind = { x, y }
      engine.context.wind = wind
      engine.addSystem('fixed-step', windSystem, { name: 'wind', before: 'collision' })
      engine.debugLayers.set('Wind', ({ line }) => {
        line(320, 180, 320 + wind.x / 4, 180 + wind.y / 4)
      })
      return () => {
        delete engine.context.wind
        engine.debugLayers.delete('Wind')
      }
    },
  }
}
```

The function also runs when you destroy the engine. If `install` throws, the engine undoes what it had done so far.

The nodes keep their `Sail` after `uninstall`. It is data that nobody reads until you install the plugin again.

::: details In which order does the engine undo a plugin?
While `install` runs, the engine keeps a list of functions. `addSystem`, `on`, `onAdd`, `onRemove` and `addCommand` each add one that undoes their work. The function that you return comes last.

`uninstall` calls the list from the end. Your function runs first, while your systems, your hooks and the plugins you require are still there. If one of them throws, the console says so and the others still run.

The list closes when `install` returns:

- What you add later, in a timer or after an `await`, is yours to remove. `addSystem` returns the system, and `on` returns a function that stops the listener.
- If `install` calls `engine.use` for another plugin, that plugin has its own list. It stays when yours leaves.

`engine.destroy()` emits `destroy`, destroys all the nodes, then undoes the plugins, the last installed first. Your `onRemove` hooks see each node leave. [Scenes](./scenes) use the same list to clear a level.
:::

## Need another plugin

`applyForce` needs physics, so the wind has `requires: ['physics']`. Both mistakes then have a clear message:

```text
Plugin wind needs physics: install it first
Cannot remove plugin physics: wind needs it
```

For a plugin that is useful but optional, check `engine.hasPlugin('physics')`.

## Work with the other packages

The renderer, the camera, the input devices and the editor find each other through the engine, so you can replace any of them:

| Place | What it holds | Set by |
| --- | --- | --- |
| `engine.context.view` | How the world is shown, to convert positions and find what is on screen | The renderer |
| `engine.context.assets` | What has been loaded, by name | `@ineka/assets` |
| `engine.inputs` | The input devices, by name | Each input plugin |
| `engine.debugLayers` | What the [editor](./editor#your-own-debug-layers) can draw over the game | Any plugin |

If you write a renderer or an input device, fill the same place. The camera, the actions and the editor then work with yours.

::: details How to add an input device
The screen and the game do not run at the same rate. A press can fall between two fixed steps, or two steps can run in the same frame. `InputState` handles this: `fixed-step` and the other phases each see a press once, even if the button goes up before the next frame.

This device is a dance mat that sends its own events:

```ts
import type { Plugin } from '@ineka/engine'
import { InputState } from '@ineka/engine'

export function danceMatPlugin(mat: DanceMat): Plugin {
  return {
    id: 'mat',
    install(engine) {
      const tiles = new InputState<string>(engine, { name: 'mat' })
      mat.onStep = tile => tiles.press(tile)
      mat.onLeave = tile => tiles.release(tile)

      engine.inputs.set('mat', {
        isDown: tile => tiles.isDown(tile),
        isPressed: tile => tiles.isPressed(tile),
        isReleased: tile => tiles.isReleased(tile),
        getValue: tile => Number(tiles.isDown(tile)),
        getActive: () => mat.tiles.filter(tile => tiles.isDown(tile)),
        simulate: (tile, value) => value ? tiles.press(tile) : tiles.release(tile),
      })
      return () => engine.inputs.delete('mat')
    },
  }
}
```

[Actions](./input) can now use `mat:up`, and `simulate` lets [tests](./testing) hold a tile. For a device that you have to ask, such as a gamepad, give a `poll` function to `InputState`: it runs at the start of each frame. The [keyboard](https://github.com/ineka-dev/engine/blob/main/packages/keyboard/src/index.ts) is a complete example.
:::
