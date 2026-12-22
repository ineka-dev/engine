---
description: Find what is slow, what each thing costs in milliseconds, and how to make a system faster
---

# Performance

Most 2D games in a browser are slow because of what they draw, or because of one heavy system. Measure first, then change the slowest thing.

<Example name="performance-crowd" keys="Space adds 500 squares. Find where your computer slows down" touch="Space" code="false" />

## Find the slow part

Open the [editor](./editor) in your game and look at the graph of the toolbar. At 60 frames per second, a frame has 16.7 ms for everything. The performance window lists your systems and the time that each one takes.

Then test on the slowest device you want to support. A phone from five years ago can need ten times longer than your computer.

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

Look at the second and the fourth lines. Ineka does not make your loops faster than objects would. With a few thousand nodes, you won't notice them.

## Smooth movement has a price

The engine shows nodes between their last two fixed steps, so that they move without stutter on a 144 Hz screen. This takes more time than the movement itself:

| Moving nodes | Whole frame | With `interpolate: false` |
| --- | --- | --- |
| 1,000 | 0.4 ms | 0.02 ms |
| 10,000 | 3.8 ms | 0.16 ms |

Below 2,000 moving nodes, leave it on. For a bullet storm, turn it off and move what the eye follows in a `step` system:

```ts
const engine = new Engine({ interpolate: false })
```

## Write a faster system

`defineSystem` calls a function for each node. When a system shows up in the profiler, write the loop yourself:

```ts
engine.addSystem('fixed-step', (engine, delta) => {
  const { traits: [transform, velocity], activeNodes, activeNodeCount } = engine.query(Transform, Velocity)
  const { x, y } = transform.data
  const { x: speedX, y: speedY } = velocity.data

  for (let i = 0; i < activeNodeCount; i++) {
    const id = activeNodes[i]
    x[id] += speedX[id] * delta
    y[id] += speedY[id] * delta
  }
}, { name: 'move' })
```

This is about three times faster, and longer to read. Keep it for the one or two systems that need it. If your loop creates or destroys nodes, read [Create and destroy in a loop](./queries#create-and-destroy-in-a-loop) first.

## Draw less

- **Put your images in one spritesheet.** PixiJS draws sprites that share a texture together.
- **Change a `Text` when its value changes.** Each new string makes a new image of the text. The traits do this check for you if you write the same string again.
- **Hide what is far away.** With a camera, set `Display.visible` to `0` for the rooms that the player has left, or destroy them.

## Check less

- **Use layers for collisions.** Bullets that cannot hit each other should not test each other: see [Choose what touches what](./collision#choose-what-touches-what).
- **Don't think at each step.** An enemy can look for the player five times per second, and nobody will notice. Keep a timer in its trait.
- **Tell the engine your size.** `new Engine({ initialCapacity: 50_000 })` avoids a pause when the game passes 10,000 nodes. A small game can use `1000` and save memory.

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
