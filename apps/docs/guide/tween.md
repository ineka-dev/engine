---
description: Animate a number over time, with easings and sequences
---

# Tween

A tween changes a number over time. Use one to open a door, make a button grow or count up a score.

<Example name="tween" keys="The same move with seven easings" code="false" />

```bash
npm install @ineka/tween
```

You have no plugin to install. The first tween adds a system named `tween` to the `step` phase.

## Move something

Give `tween` a node, a trait, the values to reach and a duration in seconds:

```ts
import { Transform } from '@ineka/engine'
import { easeOutCubic, tween } from '@ineka/tween'

tween(engine, door, Transform, { y: 80 }, { duration: 0.5, ease: easeOutCubic })
```

It starts from the values the node has now and ends on the ones you give. You can animate the number fields of any trait, including yours.

| Option | Default | |
| --- | --- | --- |
| `duration` | | In seconds |
| `delay` | `0` | Seconds to wait first. The tween reads its start values after this delay |
| `ease` | `linear` | How the speed changes, see below |
| `repeat` | `0` | How many more times to play it. `Infinity` keeps going |
| `yoyo` | `false` | Come back on every second play |
| `onUpdate` | | Called after each change |
| `onComplete` | | Called at the end, and not if you stop the tween |

A coin that floats up and down needs `ease`, `repeat` and `yoyo`:

```ts
tween(engine, coin, Transform, { y: 90 }, {
  duration: 0.8,
  ease: easeInOutSine,
  repeat: Infinity,
  yoyo: true,
})
```

Tweens use game time. They stop when you call `engine.pause()`, and run at half speed when `engine.time.scale` is `0.5`.

::: details When a tween runs, and what it costs
A tween that a system starts during a frame writes its first value on the next one. At the end, it writes the target itself, without a rounding error.

A tween is an object in a list, unlike the data of your traits. With tweens of two fields, in Node.js on a Ryzen 7 7800X3D:

| Tweens | Time for each frame |
| --- | --- |
| 1,000 | 0.09 ms |
| 10,000 | 0.54 ms |

For 10,000 particles, a [system](./concepts#systems) over two arrays is still faster, and creates no object.

The `step` phase follows the screen, so a tween does not give the same positions on two computers. For a rule that must be exact, see [Tween or velocity?](#tween-or-velocity).

Source: [`player.ts`](https://github.com/ineka-dev/engine/blob/main/packages/tween/src/player.ts).
:::

## Pick an easing

An easing decides where the tween is fast and where it is slow. `easeIn` starts slow, `easeOut` ends slow and `easeInOut` does both. From soft to strong you have `Sine`, `Quad`, `Cubic` and `Expo`. `Back` and `Elastic` go past the target and come back, and `Bounce` bounces on it.

| For | Try |
| --- | --- |
| A menu, a door, anything that answers a key | `easeOutCubic`: it reacts at once, then settles |
| Something that falls | `easeInQuad` |
| A pickup, a button that pops | `easeOutBack` |
| Something that floats | `easeInOutSine`, with `yoyo` |

An easing is a function from 0 to 1, so you can write your own:

```ts
const inFourSteps = (t: number) => Math.floor(t * 4) / 4
```

::: details What to use when the target keeps changing
A new tween starts from the current value, but it does not know the current speed. A door that goes up, and that you tween down with `easeInOutSine`, stops for a moment before it turns back. A door that you open now and then can do that. A menu cursor or a health bar cannot, because its target changes many times per second.

For those, go a part of the way at each frame. This has no duration, so nothing can interrupt it:

```ts
const HALF_LIFE = 0.06 // Seconds to go half of the way

engine.addSystem('step', (engine, delta) => {
  const { x } = engine.get(Transform).data
  x[cursor] += (targetX - x[cursor]) * (1 - 2 ** (-delta / HALF_LIFE))
}, { name: 'cursor' })
```

The [camera](./camera#follow-a-node) follows its target with this formula.
:::

## Know when it ends

`tween` returns a handle:

```ts
const move = tween(engine, door, Transform, { y: 80 }, { duration: 0.5 })

move.pause()
move.resume()
move.finish() // Go to the end now, and call onComplete
move.stop() // Stay here, and do not call onComplete
move.state // 'playing', 'paused', 'finished' or 'stopped'
```

`finished` is a promise. It gives `true` at the end, or `false` if something stopped the tween before:

```ts
if (await tween(engine, door, Transform, { y: 80 }, { duration: 0.5 }).finished)
  enterRoom(engine)
```

The engine stops a tween for you when you destroy its node or the engine, or when you remove the trait. If you start another tween on the same field, the last one wins, and the first continues with its other fields.

## Chain several moves

`sequence` plays steps one after the other. Each step is a function, called when its turn comes. Return an array to play several tweens together, or nothing to go on at once:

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

A sequence returns the same handle as a tween, so a step can be another sequence. Its options are `repeat`, `onComplete` and `node`.

You could also write `await` between two tweens. `sequence` is better for animation: when a step ends in the middle of a frame, the next one gets the time that is left.

::: warning Give a node to your sequence
With `{ node: chest }`, the sequence stops when you destroy the chest. Without it, a later step could move the wrong thing: its number may belong to a new node by then.
:::

## Animate something else

`tweenValue` passes each value to a function. Use it for numbers that live outside a trait:

```ts
tweenValue(engine, 0, 1500, (value) => {
  engine.get(Text).data.text[score] = value.toFixed(0)
}, { duration: 1, node: score })
```

`wait` is a timer that respects the pause, unlike `setTimeout`:

```ts
wait(engine, 3, { onComplete: () => spawnBoss(engine), node: arena })
```

If you use [scenes](./scenes), stop the timers that have no node when the scene ends:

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

A tween writes the position each frame. A body that `fixed-step` also moves would receive two orders, so change its speed instead.
