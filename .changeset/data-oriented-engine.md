---
"@ineka/engine": major
"@ineka/pixi": major
"@ineka/gamepad": major
"@ineka/howler": major
"@ineka/keyboard": major
---

Moved to a data-oriented graph: nodes are integer IDs, and traits are arrays indexed by node.

- Systems run in phases: `input`, `fixed-step`, `step`, `transform`, `render`. `addSystem` returns a system that can be disabled or removed, and one that fails no longer stops the game.
- Queries do not change while a system runs, so nodes can be created and destroyed anywhere.
- `addChild` moves a node from its previous parent and refuses cycles. Destroying a node twice is safe.
- `getNodeRef` and `resolveNodeRef` keep a reference to a node that may be destroyed. `createNodeId` and `getNodeIdIndex` are gone.
- Traits have a `name`, no limit on their number, and typed fields: `i32()`, `f64()` and `nodeRef()`.
- Added `pause`, `resume`, `stepOnce`, `time.scale` and `time.alpha`.
- Key and button presses shorter than a frame are no longer missed or seen twice.
- `gamepadSystem()` is now `gamepadPlugin()`.
- Objects moved in `fixed-step` are drawn smoothly at any refresh rate. Use `engine.snap` after a teleport, or `interpolate: false` to turn it off.
- `addSystem` takes `before` and `after`, to order systems by name.
- Plugins can require other ones, and `engine.uninstall` removes them with everything they have added.
- `Velocity` moved to `@ineka/physics`.
- `engine.inputs` and `engine.debugLayers` let packages work together without importing each other.
- `pixiPlugin` draws at the end of each frame of the engine in place of the ticker of the application, which showed each frame one frame late.

Mistakes in the names used to order systems are now reported, with the name that was probably meant.
