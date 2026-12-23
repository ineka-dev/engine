# @ineka/editor

## 1.0.0

### Minor Changes

- [#23](https://github.com/ineka-dev/engine/pull/23) [`0beef81`](https://github.com/ineka-dev/engine/commit/0beef81513376b7cbcf5bd7ad9be7583fff73511) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - Added an editor that opens over the running game: scene tree, inspector, debug layers, console with auto-complete, command palette and performance. Its windows and settings are remembered between visits. `addCommand` adds your own commands to it. With `@ineka/agent`, it also has a chat with a coding agent, where `@` mentions the nodes and the values of the running game. Production builds replace it with an empty plugin.

- [`15e5bf9`](https://github.com/ineka-dev/engine/commit/15e5bf91a17c4d5dc56bfa89a9e9c3014a4dc4ea) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - The Performance window shows how long the graphics card works on a frame, in browsers that tell. With `@ineka/three`, `three.measure('shadows', draw)` in `render` gives a pass its own row. Without the editor, set `engine.graphicsProfiler`.

  Debug layers can draw above the ground: `line`, `rect`, `circle` and `text` take a height after the color. In 3D, circles now lie on the ground, and the axes, the bounds, the names and the dragging of a node follow the camera and its height.

### Patch Changes

- [`c3977c8`](https://github.com/ineka-dev/engine/commit/c3977c8cd73e37af787cc114fd30f4cb30d6ba58) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - - Smooth motion takes at least 8 times less time with 10,000 moving nodes, and next to none when nothing moves. A step that made the graph grow with nodes without a `Transform` no longer fails.
  - `'0'` to `'9'` are valid key names: `isKeyPressed(engine, '1')` compiles.
  - The debug layers of the editor follow the plugins that are added and removed while it is open.
  - `engine.uninstall('editor')` removes the editor from the page, and gives the game back its speed, its systems and its pause.
- Updated dependencies [[`0beef81`](https://github.com/ineka-dev/engine/commit/0beef81513376b7cbcf5bd7ad9be7583fff73511), [`15e5bf9`](https://github.com/ineka-dev/engine/commit/15e5bf91a17c4d5dc56bfa89a9e9c3014a4dc4ea), [`c3977c8`](https://github.com/ineka-dev/engine/commit/c3977c8cd73e37af787cc114fd30f4cb30d6ba58), [`ab14f3a`](https://github.com/ineka-dev/engine/commit/ab14f3a6ab7d82449e943b5ce76cbb55eef4d87b), [`301ed18`](https://github.com/ineka-dev/engine/commit/301ed1807d9e381f4002eb742d865796518840fb)]:
  - @ineka/engine@3.0.0
