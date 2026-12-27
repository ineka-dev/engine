---
name: ineka-gameplay
description: Writes gameplay for an Ineka game - players, enemies, levels, scenes, rules, input. Use when adding or changing nodes, traits, systems, prefabs or scenes in code that imports from @ineka packages.
---

# Write gameplay with Ineka

Ineka is not like the engines you know, and the code that you remember may be for another version. Read the guide first: `ineka_docs` with a `query`, or `npx ineka docs <words>`. Look at how this project already does it.

| To make | Read (`page`) |
| --- | --- |
| Anything, the first time | `tutorial`, then `queries` |
| A character that runs and jumps | `platformer` |
| Things that fall, bounce, are pushed | `physics` |
| Contacts, raycasts, a character that slides on walls | `collision` |
| Levels, prefabs, saving, starting again | `scenes` |
| Controls | `input` |
| Images, animations, text, score | `rendering` |
| Models and copies in 3D | `three` |
| Reflections, shadows of your own, effects in 3D | `three-passes` |
| A shortcut for the developer: win, go to a level, get all the items | `editor`: `addCommand` |

## The model

- A node is a number. Its data is in arrays, by trait: `engine.get(Transform).data.x[node]`. There is no node object and no `update()` method.
- Put data in traits and behaviour in systems. A trait without fields (`Coin`) says what a node is.
- What `enter` of a scene creates goes away with the scene, nodes and systems. Do not add systems outside of it, unless they are for the whole game.

## Mistakes that make no error

- **The order of systems.** What moves things goes `before: 'collision'`. What reacts to contacts, and destroys nodes, goes `after: 'physics'`. Give each system a `name`.
- **The unit of collisions.** The default is for a game in pixels. In a game where 1 is one meter, as is common in 3D, use `collisionPlugin({ unitsPerMeter: 1 })`, or characters stop 5 cm inside the walls.
- **Shapes that are not a box.** For a rock or a cave, use `Collider({ outline: points })`, one node per rock. A loop inside of another one is a hole, so solid things that overlap need a node each. It is for scenery: what falls or rolls needs a box or a circle.
- **`fixed-step` for gameplay**, not `step`: `step` depends on the screen.
- **Booleans are 0 and 1** in the arrays: `isOpen[id] = 1`, and `if (isOpen[id])`, not `=== true`.
- **`activeNodeCount` changes when the system ends**, not at once after `destroyNode`. Ask "was it the last one?" in a system that comes after.
- **Loop to `activeNodeCount`**, not over `activeNodes`, which is longer.
- **A trait needs its plugin**: a `Body` without `physicsPlugin` does nothing. `game_status` lists these in `problems`.
- **`Transform` is the center** of a shape and of a collider, and y goes down. A floor at `y: 580` with a height of 40 has its top at 560.
- **Pressed or down.** `isActionPressed` is true for one step, `isActionDown` as long as it is held.
- **After a teleport**, call `engine.snap(node)`.

## Then

Play it, with the `ineka-playtest` skill. For a rule that has to stay true, write a test (`page: testing`).
