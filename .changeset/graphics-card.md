---
"@ineka/engine": minor
"@ineka/pixi": minor
"@ineka/three": minor
"@ineka/editor": minor
---

The Performance window shows how long the graphics card works on a frame, in browsers that tell. With `@ineka/three`, `three.measure('shadows', draw)` in `render` gives a pass its own row. Without the editor, call `engine.measureGraphics`, and `engine.measureSystems` for the systems. Several listeners can measure at once, and the time of the whole frame alone takes one query.

Debug layers can draw above the ground: `line`, `rect`, `circle` and `text` take a height after the color. In 3D, circles now lie on the ground, and the axes, the bounds, the names and the dragging of a node follow the camera and its height.
