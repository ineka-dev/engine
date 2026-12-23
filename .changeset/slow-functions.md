---
"@ineka/agent": minor
---

`game_performance` (`npx ineka performance`) lists the functions that take the time of the systems, with their file, their line and the system that called them, also inside of packages such as `three`. It works in Chrome and Edge without any setup: `inekaAgent()` adds the header `Document-Policy: js-profiling` to the pages of the development server. For exact numbers, give it the debugging port of a browser: `npx ineka performance '{"port": 9222}'`.

A measure takes 5 seconds by default, and no longer 2.
