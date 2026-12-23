---
name: ineka-debug
description: Finds why something is wrong in a running Ineka game - nothing on screen, no collision, controls that do nothing, wrong movement, a crash. Use when the game misbehaves or the developer describes something strange in it.
---

# Find what is wrong

Look at the running game before you read all the code. The `ineka` MCP tools and `npx ineka <command>` do the same.

1. `game_status`: `errors`, then `problems`. A system that fails is only logged, and the game goes on without it.
2. Make it happen again with `game_set` and `game_advance`. A bug that you cannot repeat is a bug that you cannot say is fixed.
3. Find the first value that is wrong with `watch`: halve the steps until you have the step where it goes wrong. Then look at the systems that write this value, in the order that `game_status` gives.
4. Fix the cause. Play the same steps again.

| What is seen | Look at |
| --- | --- |
| Nothing is drawn | `onScreen` of the node. A scale or an alpha of 0? Behind another one? The camera: with one, its `Transform` is the middle of the screen |
| It goes through walls | Does each one have a `Collider`? `layer` and `mask`? `isSensor`? Is it moved by writing in `Transform`, which stops for nothing? Use `Velocity` with a `Body`, or `moveAndSlide`. Is it destroyed, or its `Collider` removed, by a system that runs before `physics`? |
| No contact is found | `game_inspect` shows what a node touches. Is the system `after: 'collision'`? |
| A control does nothing | `game_advance` with the action held. If it works, it is the key: compare with `actions` in `game_status`. If not, it is the system |
| Everything happens twice | Systems added at each start of a scene, but outside of its `enter` |
| It is not the same after a restart, or gets worse with each one | Something kept outside of the scene: a variable of the module, a listener |
| It stutters or crosses the screen | A teleport without `engine.snap(node)`, or gameplay in `step` |
| It is slow | The `ineka-performance` skill: `game_performance` tells which system, or the graphics card |
| You want to see shapes, contacts or speeds | The debug layers of `@ineka/editor`, or your own with `engine.debugLayers.set` (`page: editor`). Do not draw them in the game |
