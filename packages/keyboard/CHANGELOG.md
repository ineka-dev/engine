# @ineka/keyboard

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

- [#23](https://github.com/ineka-dev/engine/pull/23) [`ab14f3a`](https://github.com/ineka-dev/engine/commit/ab14f3a6ab7d82449e943b5ce76cbb55eef4d87b) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - Tools can press the controls of a game with `InputDevice.simulate`, list its actions with `ActionsReader.describe`, its commands with `engine.commands`, and its scene with `engine.context.scenes`.

### Patch Changes

- [`c3977c8`](https://github.com/ineka-dev/engine/commit/c3977c8cd73e37af787cc114fd30f4cb30d6ba58) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - - Smooth motion takes at least 8 times less time with 10,000 moving nodes, and next to none when nothing moves. A step that made the graph grow with nodes without a `Transform` no longer fails.
  - `'0'` to `'9'` are valid key names: `isKeyPressed(engine, '1')` compiles.
  - The debug layers of the editor follow the plugins that are added and removed while it is open.
  - `engine.uninstall('editor')` removes the editor from the page, and gives the game back its speed, its systems and its pause.
- Updated dependencies [[`0beef81`](https://github.com/ineka-dev/engine/commit/0beef81513376b7cbcf5bd7ad9be7583fff73511), [`15e5bf9`](https://github.com/ineka-dev/engine/commit/15e5bf91a17c4d5dc56bfa89a9e9c3014a4dc4ea), [`c3977c8`](https://github.com/ineka-dev/engine/commit/c3977c8cd73e37af787cc114fd30f4cb30d6ba58), [`ab14f3a`](https://github.com/ineka-dev/engine/commit/ab14f3a6ab7d82449e943b5ce76cbb55eef4d87b), [`301ed18`](https://github.com/ineka-dev/engine/commit/301ed1807d9e381f4002eb742d865796518840fb)]:
  - @ineka/engine@3.0.0
