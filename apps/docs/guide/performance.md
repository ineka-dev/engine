---
description: Find what is slow, what each thing costs in milliseconds, and how to make a system faster
---

# Performance

Most 2D games in a browser are slow because of what they draw, or because of one heavy system. Measure first, then change the slowest thing.

## Find the slow part

<Example name="crowd" code="false" keys="Press the wrench, then click the frame rate in the toolbar" />

The Performance window of the [editor](./editor) shows two times. "Graphics card" is the time to draw the pixels, and "Systems" is the time of your code. The bigger one is what you should work on.

The list has the time of each system. In this game, `spread` takes about ten times longer than `chase`: it compares each enemy with all the others. Turn a system off to see what changes.

At 60 frames per second, a frame has 16.7 ms for everything. Test on the slowest device you want to support: a phone from five years ago can need ten times longer than your computer.

### See what a pass draws

Under the time of the graphics card, the window counts what your game asks it to draw in one frame: draw calls, triangles, shader changes, and the data that you send. In 3D, open a [pass](./three-passes#name-each-pass) to see its own numbers and its heaviest models, by the name of their node or of their object in three.js.

Look for what does not belong there. A mirror that draws 213,000 triangles of ground needs a simpler ground, and a shadow pass does not need the grass. With PixiJS, the window shows the totals: it draws many sprites in one call, so no model has a number of its own.

### Find out why the game stutters

A game can run at 60 frames per second and still stop for a moment when a boss appears. "Longest frames" keeps the three longest frames of the last minute. Open one to see what happened in it:

| You read | What to do |
| --- | --- |
| `2 new shaders: MeshPhysicalMaterial for Boss` | Prepare the material while the level loads, with `renderer.compileAsync(scene, camera)` in three.js |
| `64.0 MB sent to the graphics card, mostly for Poster` | Use a smaller image, or show it once behind the loading screen |
| `200 nodes created` | Create them over several frames, or before the fight |
| `system spawn: 40 ms, usually 0.2` | Look at what this system does in one go |
| `graphics card: 353 ms for a frame just before` | The card was late. The text in brackets says what that frame asked for |
| `the garbage collector ran, probably for a part of it` | Create fewer objects in your loops: see [Write a faster system](#write-a-faster-system) |
| `another script of the page: 70 ms, loadLevel in /src/level.ts` | This code runs outside of your systems. Split it, or run it before the game starts |

When nothing in the game explains a long frame, look at the page around it. In one game, Chrome stopped for about 100 ms the first time it painted a CSS gradient behind a text, and a picture in its place solved it. Filters and shadows can be worth a try too. If nothing appears on the page at this moment, the browser or the computer did something else.

A system is one number, whatever it calls. [`npx ineka performance`](./agents#find-out-why-the-game-is-slow), from `@ineka/agent`, gives the same measures and the functions that take this time.

::: details What does the editor not count?
The editor reads the clock before and after each system. Some of the work is elsewhere:

- **The graphics card, in some browsers.** The renderer prepares the orders, and the card draws after the system returns. Chrome and Edge tell how long it takes on many computers. Firefox and Safari do not, and the window then says "not available". If your systems take 3 ms and the game still runs at 30 frames per second, look at the pixels: big transparent pictures over each other, filters, a canvas with too many pixels for the screen.
- **The engine between two systems**: the updates of the queries, and the [smooth movement](#smooth-movement-has-a-price).
- **The garbage collector.** An object that you create for each node at each step ends as a pause of a few milliseconds, at any moment. Reuse arrays, and return numbers. The browser says that it ran, and not for how long: this is why "Longest frames" says "probably".

Counting takes time too: 0.15 ms for a frame with 500 draw calls. The editor counts one frame per second and leaves it out of the times of the systems. With WebGPU, it counts nothing.

The Performance tab of the browser sees all of this.
:::

::: details Measure without the editor
`engine.measureSystems` calls your function after each system, and `engine.measureGraphics` for each frame of the graphics card:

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

Both return a function that stops them. Several can listen at once, so your game can measure while the editor is open. When nobody listens, the engine measures nothing.

The time of the graphics card comes a few frames late, and `timing` is `null` when the browser does not tell. It is the time of the whole frame, which is cheap to measure in a released game. Add `{ passes: true }` as the second argument to fill `timing.passes` with the parts that you named with [`measure`](./three-passes#name-each-pass). Browsers round their clock, to 0.1 ms in Chrome and more in Firefox: average many frames before you compare two versions of a system.

For a tool of your own, `countWork(engine)` of [`@ineka/test`](./testing) counts what each pass draws, and `watchFrames(engine)` keeps the long frames with their reasons.
:::

## What things cost

We measured these on a fast desktop computer (Ryzen 7 7800X3D, Node.js 26). Each number is the median time of one step, without drawing.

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

Ineka does not make your loops faster than objects would: compare the third and the fourth lines. With a few thousand nodes, you will not notice either of them.

## Smooth movement has a price

The engine shows nodes between their last two fixed steps, so that they move without stutter on a 144 Hz screen. It pays for the nodes that move:

| Moving nodes | Whole frame | With `interpolate: false` |
| --- | --- | --- |
| 1,000 | 0.06 ms | 0.02 ms |
| 10,000 | 0.65 ms | 0.18 ms |

Leave it on in most games. If you move tens of thousands of nodes, turn it off and move what the eye follows in a `step` system:

```ts
const engine = new Engine({ interpolate: false })
```

## Write a faster system

`defineSystem` calls a function for each node. If a system is at the top of the list, [write the loop yourself](./queries#write-your-own-loop). It is about three times faster, and longer to read, so keep it for the one or two systems that need it.

Then look at what the loop does:

- **Take the arrays before the loop**, with `const { x, y } = transform.data`.
- **Take the traits before the loop.** `engine.has(id, Frozen)` looks in a `Map` each time. Use `const frozen = engine.get(Frozen)`, then `frozen.hasNode(id)`.
- **Create nothing inside.** `{ x, y }`, `[a, b].map(…)` and `` `${id}` `` create an object or a text at each turn.
- **Compare squares** in place of `Math.hypot`, which is several times slower.

If it is still too slow, do less: fewer nodes, fewer times per second, or [`@ineka/collision`](./collision) in place of [all the pairs](./queries#write-your-own-loop).

## Draw less

- **Put your images in one spritesheet.** PixiJS sends sprites to the graphics card in groups. With a sheet, thousands of them leave in one group.
- **Change a `Text` when its value changes.** Each new string makes a new image of the text. Writing the same string again costs nothing.
- **Try without `antialias`.** It smooths the edges of shapes and of turned sprites, and a slow graphics card pays for it on the whole screen. Pictures that stand straight look the same without it.
- **Hide what is far away.** With a camera, set `Display.visible` to `0` for the rooms that the player has left, or destroy them.

::: details What the renderer does for each node, at each frame
A node with a `Sprite` has two PixiJS objects: a container, for its position and its children, and the sprite in it. At the end of each frame, the `pixi` system:

1. compares each field of `Sprite`, `Shape` and `Text` with its value at the last frame, and only touches the PixiJS object if one has changed
2. copies the position, the rotation and the scale of each node to its container
3. asks PixiJS to draw

Steps 1 and 2 also run for a node that is hidden or out of the view. `visible: false` saves step 3. For a level with 5,000 trees, destroy the rooms that are far, or draw the background as one picture.

PixiJS puts sprites in one group while they use few different textures, up to 16 on most devices. A filter, a mask or another blend mode ends the group. Rectangles and circles join the groups too. Count the `drawElements` in a WebGL inspector such as Spector.js: under 100 for each frame, the groups are fine. The code is in [`stage.ts`](https://github.com/ineka-dev/engine/blob/main/packages/pixi/src/stage.ts).
:::

## Draw less in 3D

With [`@ineka/three`](./three), your systems can take 2 ms and the graphics card 50 ms. A fast card hides this, so test on the slowest computer you want to support. A fast card also lowers its own speed when it has little to do: it can show 9 ms for work that it would finish sooner if it had to. Trust the number of the slow computer. Then try these, from the most useful:

1. **Fewer pixels.** A sharp screen has a pixel ratio of 2 or more, which means four times the pixels. Set `maxPixelRatio: 1` to see what they cost. If the game becomes fast, choose something between, such as `1.5`, or let the plugin [choose for each computer](./three-passes#draw-fewer-pixels-on-a-slow-computer).
2. **Fewer passes.** Shadows, reflections and glow draw the scene again. Give each pass a [name](./three-passes#name-each-pass), and look at the most expensive one. A smaller shadow map or a reflection at half the size is often enough.
3. **Fewer orders.** Each `Model` is at least one. Use an [`Instance`](./three#draw-thousands-of-copies) for what you repeat.
4. **Fewer triangles.** A creature that is 40 pixels high does not need 10,000 of them. Give your copies [simpler levels far away](./three#make-far-copies-simpler) and `cull: true`. A mirror and a shadow map draw them again, so [give these passes a simpler level](./three-passes#give-a-pass-its-own-copies) too.

In your own shaders, use a plain varying in place of a `flat` one when the three corners of a triangle carry the same number. The result is the same, and `flat` can be slow: WebGL reads the last corner by default, which [some graphics cards and systems have to work around](https://registry.khronos.org/webgl/extensions/WEBGL_provoking_vertex/).

If fewer pixels change nothing, the card is not what is slow: look at the systems again.

## Check less

- **Use layers for collisions.** Bullets that cannot hit each other should not test each other: see [Choose what touches what](./collision#choose-what-touches-what).
- **Think less often.** An enemy can look for the player five times per second. Keep a timer in its trait.
- **Tell the engine your size.** `new Engine({ initialCapacity: 50_000 })` avoids a pause of a few milliseconds when the game passes 10,000 nodes. A small game can use `1000` and save memory.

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
