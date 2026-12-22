# Tween

`@ineka/tween` changes numbers over time: a door that opens, a button that grows, a score that counts up.

```sh
npm install @ineka/tween
```

There is no plugin to install. The first tween adds a system named `tween` to the `step` phase.

---

## 1. Move Something

Give a node, a trait, the values to reach, and a duration in seconds.

```ts
import { Transform } from '@ineka/engine'
import { easeOutCubic, tween } from '@ineka/tween'

tween(engine, door, Transform, { y: -80 }, { duration: 0.5, ease: easeOutCubic })
```

It starts from the values that the node has now, and ends exactly on the ones you give. It works with the number fields of any trait, yours included. TypeScript refuses the other fields.

| Option | Default | |
| --- | --- | --- |
| `duration` | | In seconds |
| `delay` | `0` | Seconds to wait first. The start values are read after it |
| `ease` | `linear` | How the speed changes, see below |
| `repeat` | `0` | How many more times to play it. `Infinity` never ends |
| `yoyo` | `false` | Come back on every second play |
| `onUpdate` | | Called after each change |
| `onComplete` | | Called at the end, but not when it was stopped before |

```ts
// Floats up and down forever.
tween(engine, coin, Transform, { y: 90 }, { duration: 0.8, ease: easeInOutSine, repeat: Infinity, yoyo: true })
```

Tweens use game time: they stop while the engine is paused, and follow `engine.time.scale`.

A tween moves a node, it does not push it. For a node moved by a `fixed-step` system, change its speed instead.

---

## 2. Easings

`easeIn...` starts slowly, `easeOut...` ends slowly, and `easeInOut...` does both. From soft to strong: `Sine`, `Quad`, `Cubic`, `Expo`. For effects: `Back`, `Elastic`, `Bounce`. For most moves, `easeOutCubic` is a good choice.

An easing is a function from 0 to 1, so you can write your own:

```ts
const inFourSteps = (t: number) => Math.floor(t * 4) / 4

tween(engine, hand, Transform, { rotation: Math.PI }, { duration: 1, ease: inFourSteps })
```

---

## 3. When It Ends

`tween` returns a handle:

```ts
const move = tween(engine, door, Transform, { y: -80 }, { duration: 0.5 })

move.pause()
move.resume()
move.finish() // Go to the end now, and call onComplete
move.stop() // Stay here, and do not call onComplete
move.state // 'playing', 'paused', 'finished' or 'stopped'
```

`finished` is a promise that always resolves: to `true` at the end, or to `false` when the tween was stopped before.

```ts
if (await tween(engine, door, Transform, { y: -80 }, { duration: 0.5 }).finished)
  enterRoom(engine)
```

A tween also stops by itself:

- when its node is destroyed or loses the trait. The next node with the same ID is never moved by it;
- when the engine is destroyed;
- when another tween starts on the same field: the last one wins. If the first tween changes other fields too, it goes on with them.

---

## 4. Sequences

`sequence` plays steps one after the other. Each step is a function, called when its time comes. Return an array to play several tweens together, and nothing to go on at once.

```ts
import { easeInQuad, easeOutBack, sequence, tween, wait } from '@ineka/tween'

sequence(engine, [
  () => tween(engine, chest, Transform, { y: 40 }, { duration: 0.3, ease: easeInQuad }),
  () => wait(engine, 0.5),
  () => [
    tween(engine, chest, Transform, { scaleX: 1.5, scaleY: 1.5 }, { duration: 0.2, ease: easeOutBack }),
    tween(engine, lid, Transform, { rotation: -2 }, { duration: 0.4 }),
  ],
  () => giveReward(engine),
], { node: chest })
```

A sequence returns the same handle as a tween, so a step can also be a sequence. It has three options: `repeat`, `onComplete`, and `node`.

**Give a `node` when the steps use one.** The sequence stops when this node is destroyed. Without it, a later step could use an ID that now belongs to another node.

A sequence also stops when a tween of its current step is stopped. Its next steps are not played.

Prefer a sequence to `await` between tweens: it loses no time between two steps, even when a frame is long.

---

## 5. Values and Waits

`tweenValue` gives the values to a function, for what is not in a trait:

```ts
tweenValue(engine, 0, 1500, (value) => {
  label.text = value.toFixed(0)
}, { duration: 1 })
```

`wait` is a timer in game time. Unlike `setTimeout`, it stops with a paused game:

```ts
wait(engine, 3, { onComplete: () => spawnBoss(engine) })
```

Both accept a `node`, to stop when it is destroyed. With [scenes](./scenes), stop the ones that have no node when the scene ends:

```ts
const level = defineScene({
  name: 'level',
  enter(engine) {
    const boss = wait(engine, 30, { onComplete: () => spawnBoss(engine) })
    return () => boss.stop()
  },
})
```
