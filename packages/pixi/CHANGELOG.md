# @ineka/pixi

## 2.0.0

### Major Changes

- [#23](https://github.com/ineka-dev/engine/pull/23) [`0beef81`](https://github.com/ineka-dev/engine/commit/0beef81513376b7cbcf5bd7ad9be7583fff73511) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - Moved to a data-oriented graph: nodes are integer IDs, and traits are arrays indexed by node.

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

### Minor Changes

- [`15e5bf9`](https://github.com/ineka-dev/engine/commit/15e5bf91a17c4d5dc56bfa89a9e9c3014a4dc4ea) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - The Performance window shows how long the graphics card works on a frame, in browsers that tell. With `@ineka/three`, `three.measure('shadows', draw)` in `render` gives a pass its own row. Without the editor, set `engine.graphicsProfiler`.

  Debug layers can draw above the ground: `line`, `rect`, `circle` and `text` take a height after the color. In 3D, circles now lie on the ground, and the axes, the bounds, the names and the dragging of a node follow the camera and its height.

### Patch Changes

- [`0f31be2`](https://github.com/ineka-dev/engine/commit/0f31be29da5e108256cc00919d8378dd05e5e1bf) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - Nodes with the same `z` that are created in the same frame are drawn in the order you create them. Before, all the texts covered all the sprites, which covered all the shapes.

- Updated dependencies [[`0beef81`](https://github.com/ineka-dev/engine/commit/0beef81513376b7cbcf5bd7ad9be7583fff73511), [`15e5bf9`](https://github.com/ineka-dev/engine/commit/15e5bf91a17c4d5dc56bfa89a9e9c3014a4dc4ea), [`c3977c8`](https://github.com/ineka-dev/engine/commit/c3977c8cd73e37af787cc114fd30f4cb30d6ba58), [`ab14f3a`](https://github.com/ineka-dev/engine/commit/ab14f3a6ab7d82449e943b5ce76cbb55eef4d87b), [`301ed18`](https://github.com/ineka-dev/engine/commit/301ed1807d9e381f4002eb742d865796518840fb)]:
  - @ineka/engine@3.0.0
