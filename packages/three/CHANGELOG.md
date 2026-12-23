# @ineka/three

## 1.0.0

### Minor Changes

- [`15e5bf9`](https://github.com/ineka-dev/engine/commit/15e5bf91a17c4d5dc56bfa89a9e9c3014a4dc4ea) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - The Performance window shows how long the graphics card works on a frame, in browsers that tell. With `@ineka/three`, `three.measure('shadows', draw)` in `render` gives a pass its own row. Without the editor, set `engine.graphicsProfiler`.

  Debug layers can draw above the ground: `line`, `rect`, `circle` and `text` take a height after the color. In 3D, circles now lie on the ground, and the axes, the bounds, the names and the dragging of a node follow the camera and its height.

- [`301ed18`](https://github.com/ineka-dev/engine/commit/301ed1807d9e381f4002eb742d865796518840fb) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - `@ineka/three` draws a game in 3D with three.js: models, many copies in one draw call, and what is under the pointer.

  Traits have an `interpolate` option, so that any field can be smooth between two fixed steps. A field that changes on each frame no longer stops the moves of its node.

### Patch Changes

- Updated dependencies [[`0beef81`](https://github.com/ineka-dev/engine/commit/0beef81513376b7cbcf5bd7ad9be7583fff73511), [`15e5bf9`](https://github.com/ineka-dev/engine/commit/15e5bf91a17c4d5dc56bfa89a9e9c3014a4dc4ea), [`c3977c8`](https://github.com/ineka-dev/engine/commit/c3977c8cd73e37af787cc114fd30f4cb30d6ba58), [`ab14f3a`](https://github.com/ineka-dev/engine/commit/ab14f3a6ab7d82449e943b5ce76cbb55eef4d87b), [`301ed18`](https://github.com/ineka-dev/engine/commit/301ed1807d9e381f4002eb742d865796518840fb)]:
  - @ineka/engine@3.0.0
