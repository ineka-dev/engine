---
description: Find what is slow, what each thing costs in milliseconds, and how to make a system faster
---

# Performance

Measure first, then change the slowest thing.

## Find the slow part

<Example name="crowd" code="false" keys="Press the wrench, then click the frame rate in the toolbar" />

The Performance window of the [editor](./editor) shows two times. "Graphics card" is the time to draw, and "Systems" is the time of your code. Work on the bigger one.

The window also has the time of each system. In this game, `spread` takes about ten times longer than `chase`. Turn a system off to see what changes.

At 60 frames per second, a frame has 16.7 ms for everything. Test on the slowest device you want to support.

### See what a pass draws

Under the time of the graphics card, the window counts draw calls, triangles, shader changes and the data that you send. In 3D, open a [pass](./three-passes#name-each-pass) to see its numbers and its heaviest models. A mirror that draws 213,000 triangles of ground needs a simpler ground.

### Find out why the game stutters

"Longest frames" keeps the three longest frames of the last minute. Open one to see what happened in it:

| You read | What to do |
| --- | --- |
| `2 new shaders: MeshPhysicalMaterial for Boss` | Prepare the material while the level loads, with `renderer.compileAsync(scene, camera)` |
| `64.0 MB sent to the graphics card, mostly for Poster` | Use a smaller image, or show it once behind the loading screen |
| `200 nodes created` | Create them over several frames, or before the fight |
| `system spawn: 40 ms, usually 0.2` | Look at what this system does in one go |
| `graphics card: 353 ms for a frame just before` | The card was late. The brackets say what that frame asked for |
| `the garbage collector ran, probably for a part of it` | Create fewer objects in your loops |
| `another script of the page: 70 ms, loadLevel in /src/level.ts` | Split this code, or run it before the game starts |

If nothing in the game explains a long frame, look at the page around it. In one game, Chrome stopped for about 100 ms to paint a CSS gradient behind a text.

[`npx ineka performance`](./agents#find-out-why-the-game-is-slow) gives the same measures, and the functions that take the time.

::: details What does the editor not count?
- **The graphics card in Firefox and Safari**, which do not tell how long it works. If your systems take 3 ms and the game runs at 30 frames per second, look at the pixels.
- **The engine between two systems**: the updates of the queries, and the [smooth movement](#smooth-movement-has-a-price).
- **The length of a garbage collection.** The browser says that it ran, and not for how long.

Counting takes 0.15 ms for a frame with 500 draw calls. The editor counts one frame per second and leaves it out of the times of the systems. With WebGPU, it counts nothing.
:::

::: details Measure without the editor
```ts
const stop = engine.measureSystems((system, milliseconds) => {
  if (milliseconds > 4)
    console.warn(`${system.name} took ${milliseconds.toFixed(1)} ms`)
})

engine.measureGraphics((timing) => {
  if (timing && timing.total > 12)
    console.warn(`The graphics card took ${timing.total.toFixed(1)} ms`)
})
```

Both return a function that stops them. The time of the graphics card comes a few frames late, and `timing` is `null` when the browser does not tell. Add `{ passes: true }` to fill `timing.passes` with the parts that you named with [`measure`](./three-passes#name-each-pass).

Browsers round their clock, to 0.1 ms in Chrome and more in Firefox. Average many frames before you compare.

For a tool of your own, [`@ineka/test`](./testing) has `countWork(engine)` and `watchFrames(engine)`.
:::

## What things cost

Median time of one step without drawing, on a Ryzen 7 7800X3D with Node.js 26:

| Work | Time |
| --- | --- |
| A `defineSystem` that moves 1,000 nodes | 0.007 ms |
| A `defineSystem` that moves 10,000 nodes | 0.09 ms |
| The same with your own loop over the query | 0.03 ms |
| The same on 10,000 plain JavaScript objects | 0.03 ms |
| Create and destroy 1,000 nodes with two traits | 0.8 ms |
| 500 balls that bounce on each other | 0.5 ms |
| 1,000 balls that bounce on each other | 1.4 ms |
| 50 balls among 5,000 walls | 0.4 ms |

Your loops are as fast as they would be with objects, and not faster.

## Smooth movement has a price

The engine draws nodes between their last two fixed steps. It pays for the nodes that move:

| Moving nodes | Whole frame | With `interpolate: false` |
| --- | --- | --- |
| 1,000 | 0.06 ms | 0.02 ms |
| 10,000 | 0.65 ms | 0.18 ms |

If you move tens of thousands of nodes, turn it off with `new Engine({ interpolate: false })`, and move what the eye follows in a `step` system.

## Write a faster system

`defineSystem` calls a function for each node. [Your own loop](./queries#write-your-own-loop) is about three times faster. Then look at what the loop does:

- **Take the arrays before the loop**, with `const { x, y } = transform.data`.
- **Take the traits before the loop.** Use `const frozen = engine.get(Frozen)`, then `frozen.hasNode(id)`.
- **Create nothing inside.** `{ x, y }`, `[a, b].map(…)` and `` `${id}` `` create an object or a text at each turn.
- **Compare squares** in place of `Math.hypot`.

If it is still too slow, do less: fewer nodes, fewer times per second, or [`@ineka/collision`](./collision) in place of all the pairs.

## Draw less

- **Put your images in one spritesheet.** PixiJS then sends thousands of sprites in one group.
- **Change a `Text` when its value changes.** Each new string makes a new image.
- **Try without `antialias`.** A slow graphics card pays for it on the whole screen.
- **Hide what is far away.** Set `Display.visible` to `0` for the rooms that the player has left, or destroy them.

::: details What does the renderer do at each frame?
The `pixi` system compares the fields of `Sprite`, `Shape` and `Text` with the last frame, copies the position of each node, then asks PixiJS to draw. The first two also run for a hidden node. For a level with 5,000 trees, destroy the rooms that are far, or draw the background as one picture.

PixiJS groups sprites that use up to 16 different textures on most devices. A filter, a mask or another blend mode ends the group.
:::

## Draw less in 3D

With [`@ineka/three`](./three), your systems can take 2 ms and the graphics card 50 ms. Try these, from the most useful:

1. **Fewer pixels.** A pixel ratio of 2 means four times the pixels. Set `maxPixelRatio: 1` to see what they cost, or let the plugin [choose for each computer](./three-passes#draw-fewer-pixels-on-a-slow-computer).
2. **Fewer passes.** Shadows, reflections and glow draw the scene again. A smaller shadow map or a reflection at half the size is often enough.
3. **Fewer orders.** Each `Model` is at least one. Use an [`Instance`](./three#draw-thousands-of-copies) for what you repeat.
4. **Fewer triangles.** Give your copies [simpler levels far away](./three#make-far-copies-simpler) and `cull: true`. Give a mirror or a shadow map [a simpler level](./three-passes#give-a-pass-its-own-copies) too.

A fast card with little to do lowers its own speed, and can show 9 ms for work that it could finish sooner. Trust the number of the slow computer.

In your own shaders, avoid `flat` varyings when the three corners carry the same number: [some systems have to work around them](https://registry.khronos.org/webgl/extensions/WEBGL_provoking_vertex/).

## Check less

- **Use layers for collisions.** See [Choose what touches what](./collision#choose-what-touches-what).
- **Think less often.** An enemy can look for the player five times per second. Keep a timer in its trait.
- **Tell the engine your size.** `new Engine({ initialCapacity: 50_000 })` avoids a pause of a few milliseconds when the game passes 10,000 nodes.

## Keep it fast

A [test](./testing) can protect a level that was slow once:

```ts
it('survives 500 enemies', async () => {
  using game = await createTestGame(setup)
  for (let i = 0; i < 500; i++)
    createEnemy(game.engine)
  const start = performance.now()
  await game.advance({ steps: 60 })
  expect(performance.now() - start).toBeLessThan(500)
})
```
