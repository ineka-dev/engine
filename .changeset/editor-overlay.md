---
"@ineka/editor": minor
---

Added an editor that opens over the running game: scene tree, inspector, debug layers, console with auto-complete, command palette and performance. Its windows and settings are remembered between visits. `addCommand` adds your own commands to it. With `@ineka/agent`, it also has a chat with a coding agent, where `@` mentions the nodes and the values of the running game. Production builds replace it with an empty plugin.
