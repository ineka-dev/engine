---
name: ineka-performance
description: Finds what makes an Ineka game slow and makes it faster, with measures before and after. Use when the game is slow, stutters or heats the machine, when the frame rate drops, or before you write a tool that measures it.
---

# Make a game faster

Do not write a timer or a frame counter: they are there. Measure, change the biggest number, measure again.

1. Put the game where it is slow, with `game_set` and `game_advance`: the wave with 500 enemies, not the first second.
2. `game_performance` (`npx ineka performance`). Keep the numbers. The page has to be in front, or the browser draws nothing.
3. Compare `graphicsCard.average` with `systems.average`. The bigger one is what to work on. At 60 frames per second, a frame has 16.7 ms for everything.
4. Read the guide: `ineka_docs` with `page: performance`. It says what things cost and how to write a faster system.
5. Change one thing. Measure in the same state. Keep the change only if the number went down.

| What is seen | Look at |
| --- | --- |
| `graphicsCard` is high | Its `passes`. In 3D: shadows, reflections, `maxPixelRatio`, the number of draw calls. In 2D: filters, big transparent pictures, images that are not in one spritesheet |
| One system is high | Loops over all the pairs (use `@ineka/collision`), objects or texts created for each node, `engine.has` inside of the loop |
| One system is high, and its code looks fine | `functions`: the file and the line of what takes its time, also inside of `three` or `pixi.js`. With few `samples`, measure for longer: `{"seconds": 20}` |
| `systems.average` is low, and the frames are long | The graphics card, or a script outside of the systems: a listener, a page around the game |
| `average` is fine and `longest` is not | A pause of the garbage collector: arrays and objects created at each step. Or something made in one go: a level, a texture |
| `graphicsCard.average` is null | The browser does not tell. Draw less for a moment, such as a smaller window: if the frames get shorter, it is the card |
| `note` says that there is no graphics card | A browser without a window often has none. Ask the developer for the numbers of their own browser |

A computer that shows 60 frames per second on a 60 Hz screen may have nothing left, or almost everything: read the milliseconds, not the frame rate.

The developer sees the same in the Performance window of `@ineka/editor` (F2 in the game). To name the passes of a 3D game, use `three.measure('shadows', draw)`.

## Then

Say what you measured before and after, on what machine and in what state of the game.
