# Writing a Plugin

A plugin adds something to the engine: a renderer, an input device, a set of systems. All the official packages are plugins, and yours work the same way.

```ts
import type { Plugin } from '@ineka/engine'

export function windPlugin(): Plugin {
  return {
    id: 'wind',
    install(engine) {
      engine.addSystem('fixed-step', windSystem, { name: 'wind', before: 'physics' })
      engine.context.wind = { x: 0, y: 0 }

      return () => {
        delete engine.context.wind
      }
    },
  }
}
```

```ts
engine.use(windPlugin())
engine.uninstall('wind')
```

## What is removed for you

`engine.uninstall(id)` removes the systems, the `engine.on` listeners and the `onAdd` / `onRemove` hooks added during `install`. Return a function to undo the rest: listeners on the page, timers, what you put in the context. It also runs when the engine is destroyed.

The nodes and their traits stay.

## Needing another plugin

```ts
export function windPlugin(): Plugin {
  return {
    id: 'wind',
    requires: ['physics'],
    install(engine) { /* ... */ },
  }
}
```

`engine.use` throws when a required plugin is not there yet, and `engine.uninstall('physics')` throws while `wind` needs it.

When the other plugin is only useful, do not require it: check `engine.hasPlugin('physics')`, or use one of the shared places below.

## Working with other packages

Packages do not import each other. They meet in the engine:

| Place | What it holds | Set by |
| --- | --- | --- |
| `engine.context.view` | How the world is shown, to convert positions and find what is on screen | The renderer |
| `engine.context.assets` | What has been loaded, by name | `@ineka/assets` |
| `engine.inputs` | The input devices, by name | Each input plugin |
| `engine.debugLayers` | What the [editor](./editor) can draw over the game | Any plugin |

So a new renderer or a new input device works with the camera, the actions and the editor without a change in them.

```ts
engine.debugLayers.set('Wind', ({ line }) => line(0, 0, wind.x, wind.y, 'cyan'))
```

## Typing the context

```ts
declare module '@ineka/engine' {
  interface EngineContext {
    wind?: { x: number, y: number }
  }
}
```
