---
"@ineka/engine": minor
"@ineka/three": minor
"@ineka/editor": minor
"@ineka/agent": minor
"@ineka/test": minor
---

The Performance window and `game_performance` say why a frame is slow. For each pass: draw calls, triangles, shader changes, the data that is sent, and the heaviest models by name. For the longest frames: a new shader, a large upload, many new nodes, a slow system, a graphics card that is late, the garbage collector, or another script of the page.

In the report of `game_performance`, a pass is now an object with its `milliseconds`, in place of a number, and `systems.slowest` leaves out the systems that take almost nothing.

`countWork` and `watchFrames` of `@ineka/test` give the same to your own tools. A renderer tells what it draws with the optional `traceDraws` of its view, and `GraphicsTiming` has the `time` when the frame was drawn.
