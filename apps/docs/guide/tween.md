---
description: Animate a number over time, with easings and sequences
---

# Tween

A tween changes a number over time. Use one to open a door, make a button grow or count up a score.

<Example name="tween" keys="The same move with seven easings" code="false" />

```bash
npm install @ineka/tween
```

You have no plugin to install.

## Move something

Give `tween` a node, a trait, the values to reach and a duration in seconds:

```ts
import { Transform } from '@ineka/engine'
import { easeOutCubic, tween } from '@ineka/tween'

tween(engine, door, Transform, { y: 80 }, { duration: 0.5, ease: easeOutCubic })
```

You can animate the number fields of any trait, including yours.

| Option | Default | |
| --- | --- | --- |
| `duration` | | In seconds |
| `delay` | `0` | Seconds to wait first |
| `ease` | `linear` | How the speed changes |
| `repeat` | `0` | How many more times to play it. `Infinity` keeps going |
| `yoyo` | `false` | Come back on every second play |
| `onUpdate` | | Called after each change |
| `onComplete` | | Called at the end, and not if you stop the tween |

This coin floats up and down:

```ts
tween(engine, coin, Transform, { y: 90 }, {
  duration: 0.8,
  ease: easeInOutSine,
  repeat: Infinity,
  yoyo: true,
})
```

Tweens use game time: they stop with `engine.pause()`, and slow down with `engine.time.scale`.

::: details What do tweens cost?
| Tweens of two fields | Time per frame (Ryzen 7 7800X3D) |
| --- | --- |
| 1,000 | 0.09 ms |
| 10,000 | 0.54 ms |

For 10,000 particles, a [system](./concepts#systems) over two arrays is faster and creates no object.
:::

## Pick an easing

`easeIn` starts slow, `easeOut` ends slow and `easeInOut` does both. From soft to strong you have `Sine`, `Quad`, `Cubic` and `Expo`. `Back` and `Elastic` go past the target and come back, and `Bounce` bounces on it.

| For | Try |
| --- | --- |
| A menu, a door, anything that answers a key | `easeOutCubic` |
| Something that falls | `easeInQuad` |
| A pickup, a button that pops | `easeOutBack` |
| Something that floats | `easeInOutSine`, with `yoyo` |

An easing is a function from 0 to 1, so you can write your own:

```ts
const inFourSteps = (t: number) => Math.floor(t * 4) / 4
```

::: details When the target keeps changing
A new tween does not know the current speed, so a menu cursor or a health bar would stop and start. Go a part of the way at each frame instead:

```ts
const HALF_LIFE = 0.06 // Seconds to go half of the way

engine.addSystem('step', (engine, delta) => {
  const { x } = engine.get(Transform).data
  x[cursor] += (targetX - x[cursor]) * (1 - 2 ** (-delta / HALF_LIFE))
}, { name: 'cursor' })
```
:::

## Know when it ends

```ts
const move = tween(engine, door, Transform, { y: 80 }, { duration: 0.5 })

move.pause()
move.resume()
move.finish() // Go to the end now, and call onComplete
move.stop() // Stay here, and do not call onComplete
move.state // 'playing', 'paused', 'finished' or 'stopped'
```

`finished` is a promise. It gives `true` at the end, or `false` if something stopped the tween:

```ts
if (await tween(engine, door, Transform, { y: 80 }, { duration: 0.5 }).finished)
  enterRoom(engine)
```

A tween stops when you destroy its node or remove the trait. If you start another one on the same field, the last one wins.

## Chain several moves

`sequence` plays steps one after the other. Return an array to play several tweens together:

```ts
import { easeOutBack, sequence, tween, wait } from '@ineka/tween'

sequence(engine, [
  () => tween(engine, chest, Transform, { y: 260 }, { duration: 0.5 }),
  () => wait(engine, 0.4),
  () => [
    tween(engine, lid, Transform, { rotation: -2 }, { duration: 0.4 }),
    tween(engine, gem, Transform, { y: -120 }, { duration: 0.6, ease: easeOutBack }),
  ],
  () => addScore(engine),
], { node: chest })
```

With `{ node: chest }`, the sequence stops when you destroy the chest. Without it, a later step could move a new node that has the same number.

A sequence returns the same handle as a tween, so a step can be another sequence.

## Animate something else

`tweenValue` passes each value to a function:

```ts
tweenValue(engine, 0, 1500, (value) => {
  engine.get(Text).data.text[score] = value.toFixed(0)
}, { duration: 1, node: score })
```

`wait` is a timer that respects the pause:

```ts
wait(engine, 3, { onComplete: () => spawnBoss(engine), node: arena })
```

In a [scene](./scenes), stop the timers that have no node when the scene ends:

```ts
const level = defineScene({
  name: 'level',
  enter(engine) {
    const boss = wait(engine, 30, { onComplete: () => spawnBoss(engine) })
    return () => boss.stop()
  },
})
```

## Tween or velocity?

| You want | Use |
| --- | --- |
| A menu, a door, a pickup that pops | A tween |
| A platform that carries or pushes the player | [`Velocity`](./physics) on a kinematic body |
| A character that follows the keys | A system in `fixed-step`, see [Move a player](./movement) |
