---
description: Group systems, traits and shared data in a plugin, with typed context, dependencies and clean-up
---

# Writing a plugin

A plugin groups systems and data that a game adds with one line. It is an object with an `id` and an `install` function.

This page builds a wind that pushes the nodes that have a sail:

```ts
engine.use(collisionPlugin())
engine.use(physicsPlugin())
engine.use(windPlugin({ x: 200 }))

createNode(engine, [Transform({ x: 100, y: 200 }), Body(), Sail({ size: 2 })])
```

## Start with a system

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

Name your systems, so that others can run `before: 'wind'`. With `plugin: 'wind'` in the trait, [tests and agents](./agents) report a `Sail` in a game that has no wind.

## Share data in the context

Put what the game can read or change in `engine.context`:

```ts
const windSystem = defineSystem([Sail], (engine, delta, id, sail) => {
  const { x, y } = engine.context.wind!
  applyForce(engine, id, x * sail.data.size[id], y * sail.data.size[id])
})
```

Declare the key next to the plugin, and each game that imports it gets the type:

```ts
import type { Point } from '@ineka/engine'

declare module '@ineka/engine' {
  interface EngineContext {
    /** How hard the wind blows. Change `x` and `y` at any time. */
    wind?: Point
  }
}
```

A variable of the module would be shared by two engines, and by two [tests](./testing).

## Clean up

`engine.uninstall('wind')` removes the plugin. The engine undoes most of `install`:

| The engine undoes | You undo |
| --- | --- |
| Systems from `engine.addSystem` | Keys of `engine.context`, `engine.inputs` and `engine.debugLayers` |
| Listeners from `engine.on` | Listeners on the page |
| Trait hooks: `onAdd` and `onRemove` | Timers and requests |
| [Commands](./editor#your-own-commands) from `addCommand` | Elements that you added to the page |

Return a function from `install` for your part. This is the whole plugin:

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

The function also runs when you destroy the engine.

::: details In which order does the engine undo a plugin?
Your function runs first, while your systems and the plugins you require are still there. The engine then undoes the rest, the last thing first.

What you add after `install` returns, in a timer or after an `await`, is yours to remove. A plugin that you install from yours stays when yours leaves.
:::

## Need another plugin

With `requires: ['physics']`, both mistakes have a clear message:

```text
Plugin wind needs physics: install it first
Cannot remove plugin physics: wind needs it
```

If the other plugin is optional, check `engine.hasPlugin('physics')`.

## Work with the other packages

Packages find each other through the engine, so you can replace any of them:

| Place | What it holds | Set by |
| --- | --- | --- |
| `engine.context.view` | How the world is shown | The renderer |
| `engine.context.assets` | What has been loaded, by name | `@ineka/assets` |
| `engine.inputs` | The input devices, by name | Each input plugin |
| `engine.debugLayers` | What the [editor](./editor#your-own-debug-layers) can draw over the game | Any plugin |

::: details Add an input device
`InputState` makes sure that `fixed-step` and the other phases each see a press once, at any screen rate. This device is a dance mat with its own events:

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

[Actions](./input#actions) can now use `mat:up`, and [tests](./testing) can hold a tile. If you have to ask your device for its state, give a `poll` function to `InputState`. The [keyboard](https://github.com/ineka-dev/engine/blob/main/packages/keyboard/src/index.ts) is a complete example.
:::
