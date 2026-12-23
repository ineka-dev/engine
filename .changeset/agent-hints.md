---
"@ineka/agent": minor
---

The development server says when `npx ineka init` was never run, when its files are from another version, and when the game has no editor. `inekaAgent({ hints: false })` turns this off.

`game_performance` (`npx ineka performance`) measures the frame rate, each system and the graphics card. The new skill `ineka-performance` tells agents how to use it, and the lines in `AGENTS.md` name the editor.

`ineka_docs` also has the code of the examples, for the installed version: `npx ineka docs '{"page": "example-breakout"}'`. `npx ineka init` only names the steps that are left.
