---
name: ineka-performance
description: Finds what makes an Ineka game slow and makes it faster, with measures before and after. Use when the game is slow, stutters or heats the machine, when the frame rate drops, or before you write a tool that measures it.
---

# Make a game faster

Do not write a timer or a frame counter: they are there. Measure, change the biggest number, measure again.

1. Put the game where it is slow, with `game_set` and `game_advance`: the wave with 500 enemies, not the first second.
2. `game_performance` (`npx ineka performance`). Keep the numbers. The page has to be in front, or the browser draws nothing.
3. Read the answer in this order:
   - **The times.** Compare `graphicsCard.average` with `systems.average`. The bigger one is what to work on. At 60 frames per second, a frame has 16.7 ms for everything. If both are low and the game stutters, read `longestFrames`.
   - **The passes and their models**, when the graphics card is the bigger one: `graphicsCard.passes`, then `heaviest` in the slowest pass.
   - **The functions**, when a system is the bigger one: `systems.slowest`, then the entries of `functions` with the name of this system.
4. Read the guide: `ineka_docs` with `page: performance`. It says what things cost and how to write a faster system.
5. Change one thing. Measure in the same state. Keep the change only if the number went down.

| What is seen | Look at |
| --- | --- |
| `graphicsCard.average` is high | In the slowest pass, what nobody sees there, such as the ground in a mirror: take it out first. In 2D: filters, big transparent pictures, images that are not in one spritesheet |
| A pass has few `triangles` and many `milliseconds` | Its pixels: `maxPixelRatio`, the size of its target, lights and effects. `adaptive: new AdaptiveScale()` of `threePlugin` draws fewer pixels while the card is late |
| `drawCalls` is in the hundreds | What is repeated in `heaviest`: `Instance` in 3D, one spritesheet in 2D |
| `sentKilobytes` is in the thousands | What is sent again in each frame: large arrays with `needsUpdate`, a canvas or a video as a texture |
| One system is high | The file and the line that `functions` gives, also inside of `three` or `pixi.js`. Often it is a loop over all the pairs (use `@ineka/collision`), objects or texts created for each node, or `engine.has` inside of the loop. With few `samples`, measure for longer: `{"seconds": 20}` |
| `systems.average` is low, and the frames are long | The graphics card, or a script outside of the systems: a listener, a page around the game |
| `frame.average` is fine and `frame.longest` is not | `longestFrames`: each one says `why`. To catch a pause, cause it while the measure runs, with a longer `seconds` |
| `why` names a new shader | Prepare the material while the level loads: `renderer.compileAsync(scene, camera)` |
| `why` says that nothing in the game explains it | The page around the canvas: a CSS gradient, `filter`, `backdrop-filter` or `box-shadow` that appears at this moment. Take it out and measure again. If that was it, use a picture |
| `why` names the garbage collector, or `collectionsPerSecond` is above 5 | Arrays and objects created at each step. The page cannot say how long it took |
| `graphicsCard.average` is null | The browser does not tell. Draw less for a moment, such as a smaller window: if the frames get shorter, it is the card |
| `note` says that there is no graphics card | A browser without a window often has none. Ask the developer for the numbers of their own browser |

A computer that shows 60 frames per second on a 60 Hz screen may have nothing left, or almost everything: read the milliseconds, not the frame rate.

The counts are for one frame. They come from ten frames after the measure, so they do not make the times longer. What is not in the answer, such as `sentKilobytes`, is 0. A graphics card works after the script: a heavy frame often shows as a pause a few frames later, and `why` then says what that frame has asked for.

The developer sees the same, without the functions, in the Performance window of `@ineka/editor` (F2 in the game). To name the passes of a 3D game, use `three.measure('shadows', draw)`.

## Then

Say what you measured before and after, on what machine and in what state of the game.
