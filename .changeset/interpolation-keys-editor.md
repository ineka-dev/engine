---
"@ineka/engine": patch
"@ineka/keyboard": patch
"@ineka/editor": patch
---

- Smooth motion takes at least 8 times less time with 10,000 moving nodes, and next to none when nothing moves. A step that made the graph grow with nodes without a `Transform` no longer fails.
- `'0'` to `'9'` are valid key names: `isKeyPressed(engine, '1')` compiles.
- The debug layers of the editor follow the plugins that are added and removed while it is open.
- `engine.uninstall('editor')` removes the editor from the page, and gives the game back its speed, its systems and its pause.
