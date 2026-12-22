---
description: Animate a number over time, with easings and sequences
---

# Tween

A tween changes a number over time. Use one to open a door, make a button grow or count up a score.

<Example name="tween-door" keys="Space opens and closes the door" touch="Space" />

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

It starts from the values the node has now and ends on the ones you give. You can animate the number fields of any trait, including yours. TypeScript refuses the other fields.

| Option | Default | |
| --- | --- | --- |
| `duration` | | In seconds |
| `delay` | `0` | Seconds to wait first. The tween reads its start values after this delay |
| `ease` | `linear` | How the speed changes, see below |
| `repeat` | `0` | How many more times to play it. `Infinity` keeps going |
| `yoyo` | `false` | Come back on every second play |
| `onUpdate` | | Called after each change |
| `onComplete` | | Called at the end. If you stop the tween, you get no call |

A coin that floats up and down needs three of them:

```ts
tween(engine, coin, Transform, { y: 90 }, { duration: 0.8, ease: easeInOutSine, repeat: Infinity, yoyo: true })
```

::: tip Pause and slow motion
Tweens use game time. They stop when you call `engine.pause()`, and run at half speed when `engine.time.scale` is `0.5`.
:::

## Pick an easing

An easing decides where the tween is fast and where it is slow.

<Example name="tween-easings" keys="The same move with seven easings" code="false" />

`easeIn` starts slow, `easeOut` ends slow and `easeInOut` does both. From soft to strong you have `Sine`, `Quad`, `Cubic` and `Expo`. `Back`, `Elastic` and `Bounce` go past the target or bounce on it. Start with `easeOutCubic`: it reacts at once to the player, then settles.

An easing is a function from 0 to 1, so you can write your own:

```ts
const inFourSteps = (t: number) => Math.floor(t * 4) / 4

tween(engine, hand, Transform, { rotation: Math.PI }, { duration: 1, ease: inFourSteps })
```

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

The engine stops a tween for you in three cases:

- You destroy its node, or remove the trait. The next node with the same number stays where it is.
- You destroy the engine.
- You start another tween on the same field. The last one wins, and the first continues with its other fields.

## Chain several moves

`sequence` plays steps one after the other. Each step is a function, and `sequence` calls it when its turn comes. Return an array to play several tweens together.

<Example name="tween-sequence" region="sequence" keys="Restart to see it again" />

A sequence returns the same handle as a tween, so a step can be another sequence. Its options are `repeat`, `onComplete` and `node`.

::: warning Give a node to your sequence
With `{ node: chest }`, the sequence stops when you destroy the chest. Without it, a later step could move the wrong thing: its number may belong to a new node by then.
:::

You could also write `await` between two tweens. `sequence` is better for animation, because it loses no time between two steps when a frame is long.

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
