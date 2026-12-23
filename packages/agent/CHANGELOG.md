# @ineka/agent

## 1.0.0

### Minor Changes

- [`cfc0831`](https://github.com/ineka-dev/engine/commit/cfc0831d29936d38b93b25b24d32e003bff63aac) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - The development server says when `npx ineka init` was never run, when its files are from another version, and when the game has no editor. `inekaAgent({ hints: false })` turns this off.

  `game_performance` (`npx ineka performance`) measures the frame rate, each system and the graphics card. The new skill `ineka-performance` tells agents how to use it, and the lines in `AGENTS.md` name the editor.

  `ineka_docs` also has the code of the examples, for the installed version: `npx ineka docs '{"page": "example-breakout"}'`. `npx ineka init` only names the steps that are left.

- [#23](https://github.com/ineka-dev/engine/pull/23) [`e877c12`](https://github.com/ineka-dev/engine/commit/e877c120443ad62591d7dc44933a85a9cc458e56) Thanks [@ColinEspinas](https://github.com/ColinEspinas)! - First version. `@ineka/test` plays a game from a test, without a browser. `@ineka/agent` lets coding agents play the running game, with an MCP server, a command line and skills, and gives the editor its chat.

### Patch Changes

- Updated dependencies [[`0beef81`](https://github.com/ineka-dev/engine/commit/0beef81513376b7cbcf5bd7ad9be7583fff73511), [`15e5bf9`](https://github.com/ineka-dev/engine/commit/15e5bf91a17c4d5dc56bfa89a9e9c3014a4dc4ea), [`c3977c8`](https://github.com/ineka-dev/engine/commit/c3977c8cd73e37af787cc114fd30f4cb30d6ba58), [`ab14f3a`](https://github.com/ineka-dev/engine/commit/ab14f3a6ab7d82449e943b5ce76cbb55eef4d87b), [`301ed18`](https://github.com/ineka-dev/engine/commit/301ed1807d9e381f4002eb742d865796518840fb)]:
  - @ineka/engine@3.0.0
