---
"@ineka/engine": major
---

A new engine, with another API. Nodes are now numbers, traits hold their data in arrays, and systems change this data. A game written for version 2 does not run on it: start from the [guide](https://ineka-dev.github.io/engine/guide/).

**The game loop**

- Systems run in phases: `input`, `fixed-step`, `step`, `transform` and `render`. In a phase, `before` and `after` order them by name.
- `addSystem` returns a system that you can turn off or remove. One that fails is logged, and the game goes on.
- `pause`, `resume`, `stepOnce`, `time.scale` and `time.alpha`.
- What moves in `fixed-step` is smooth at any refresh rate. Call `engine.snap` after a teleport, or turn it off with `interpolate: false`. The `interpolate` option of a trait does the same for any field.

**The data**

- A query does not change while a system runs, so you can create and destroy nodes anywhere.
- Traits have a `name`, and typed fields such as `i32()`, `f64()` and `nodeRef()`. Their number has no limit.
- `getNodeRef` and `resolveNodeRef` keep a reference to a node that another system can destroy.
- `addChild` takes the node from its previous parent, and refuses cycles.

**The packages**

- A plugin can require other ones. `engine.uninstall` removes one with everything it has added.
- `engine.inputs`, `engine.debugLayers` and `engine.commands` let packages work together without importing each other.
- `engine.measureSystems` and `engine.measureGraphics` tell how long each system and the graphics card take.
