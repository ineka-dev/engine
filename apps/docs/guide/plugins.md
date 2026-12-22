---
description: Group systems, traits and shared data in a plugin, with typed context, dependencies and clean-up
---

# Writing a plugin

A plugin is an object with a name and an `install` function. It groups systems, traits and shared data, so that one line adds them to a game and another one takes them away. The official packages are plugins, and yours work the same way.

This page builds one from start to end: a wind that pushes whatever has a sail.

<Example name="plugins-wind" region="plugin" keys="Left and Right blow. Space removes the plugin, or installs it again" touch="ArrowLeft ArrowRight Space" />

```ts
engine.use(collisionPlugin())
engine.use(physicsPlugin())
engine.use(windPlugin({ x: 200 }))
```

A game then gives a `Sail` to its nodes, and changes `engine.context.wind.x` when the weather turns.

## Start with a system

The smallest plugin adds one system:

```ts
import type { Plugin } from '@ineka/engine'

export function windPlugin(): Plugin {
  return {
    id: 'wind',
    install(engine) {
      engine.addSystem('fixed-step', windSystem, { name: 'wind', before: 'collision' })
    },
  }
}
```

Write a function that returns the plugin, even without options. You can then add some later, and two games on one page do not share anything.

Give a name to your systems. Other people put theirs `before: 'wind'` or `after: 'wind'`, see [Decide which system runs first](./queries#decide-which-system-runs-first).

A game can install a plugin once. A second `engine.use` with the same `id` does nothing, and the console says `Plugin wind is already installed.`

## Share data in the context

`engine.context` is where a plugin leaves what the game may read or change. The wind puts its direction there:

```ts
engine.context.wind = { x: 0, y: 0 }
```

TypeScript does not know this key yet. Declare it next to the plugin, and each game that imports your package gets the type:

```ts
import type { Point } from '@ineka/engine'

declare module '@ineka/engine' {
  interface EngineContext {
    /** How hard the wind blows. Change `x` and `y` at any time. */
    wind?: Point
  }
}
```

Keep the `?`. A game without your plugin has no wind, and TypeScript then asks people to check.

Do not store the wind in a variable of the module: two engines would share it, and so would two [tests](./testing).

## Clean up

`engine.uninstall('wind')` removes the plugin. The engine undoes for you what you did during `install`:

| Undone for you | Undone by you |
| --- | --- |
| Systems from `engine.addSystem` | Keys of `engine.context`, `engine.inputs` and `engine.debugLayers` |
| Listeners from `engine.on` | Listeners on the page, such as `window.addEventListener` |
| Trait hooks: `onAdd` and `onRemove` | Timers and requests |
| [Commands](./editor#your-own-commands) from `addCommand` | Elements that you added to the page |

Return a function from `install` for the second column:

```ts
export function windPlugin(): Plugin {
  return {
    id: 'wind',
    install(engine) {
      const listeners = new AbortController()
      window.addEventListener('blur', () => engine.pause(), { signal: listeners.signal })
      engine.context.wind = { x: 0, y: 0 }

      return () => {
        listeners.abort()
        delete engine.context.wind
      }
    },
  }
}
```

This function also runs when you destroy the engine. If `install` throws, the engine undoes what it had already done, and the game does not keep half of a plugin.

::: warning The nodes and their traits stay
After `engine.uninstall('wind')`, the snow still has its `Sail`. The trait is data that nobody reads, until you install the plugin again. Press Space twice in the game above: the wind finds its snow again.
:::

The engine records what you add while `install` runs. A system that you add later, in a timer or after an `await`, is yours to remove.

## Need another plugin

The wind calls `applyForce`, which means nothing without physics. Say so with `requires`:

```ts
export function windPlugin(): Plugin {
  return {
    id: 'wind',
    requires: ['physics'],
    install(engine) { /* … */ },
  }
}
```

Both mistakes then have a clear message:

```text
Plugin wind needs physics: install it first
Cannot remove plugin physics: wind needs it
```

For a plugin that is useful but not needed, check `engine.hasPlugin('physics')` and do without it.

A trait can say which plugin it needs too. With `plugin: 'wind'` in the options of `defineTrait`, [tests and agents](./agents) report a `Sail` in a game that has no wind.

## Work with the other packages

The renderer, the camera, the input devices and the editor meet in the engine, so that you can replace one of them:

| Place | What it holds | Set by |
| --- | --- | --- |
| `engine.context.view` | How the world is shown, to convert positions and find what is on screen | The renderer |
| `engine.context.assets` | What has been loaded, by name | `@ineka/assets` |
| `engine.inputs` | The input devices, by name | Each input plugin |
| `engine.debugLayers` | What the [editor](./editor#your-own-debug-layers) can draw over the game | Any plugin |

If you write a renderer or an input device, fill the same place: the camera, the actions and the editor then work with yours. `InputState` from `@ineka/engine` does the hard part of a device, which is to show each press once to `fixed-step` and once to the other phases.

A debug layer costs nothing while the editor is closed. The one of the wind draws a line from the center of the screen, longer when it blows harder. Open the editor in the game above, choose `Wind` in the layers, and blow.
