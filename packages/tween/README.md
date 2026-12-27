# @ineka/tween

Animates numbers in [Ineka](https://github.com/ineka-dev/engine) games: positions, sizes, scores.

```sh
npm install @ineka/tween
```

A door opens, then the key shrinks and disappears:

```ts
import { destroyNode, Transform } from '@ineka/engine'
import { easeInBack, easeOutCubic, sequence, tween, wait } from '@ineka/tween'

export function openDoor(engine, door, key) {
  return sequence(engine, [
    () => tween(engine, door, Transform, { y: -80 }, { duration: 0.5, ease: easeOutCubic }),
    () => wait(engine, 0.2),
    () => tween(engine, key, Transform, { scaleX: 0, scaleY: 0 }, { duration: 0.3, ease: easeInBack }),
    () => destroyNode(engine, key),
  ], { node: key })
}
```

## Functions

| Function | |
| --- | --- |
| `tween(engine, node, Trait, { field: value }, options)` | Changes number fields of a trait |
| `tweenValue(engine, from, to, callback, options)` | Gives the values to a function |
| `wait(engine, seconds, { node, onComplete })` | Waits, in game time |
| `sequence(engine, steps, { repeat, node, onComplete })` | Plays steps one after the other |

They all return a handle: `pause()`, `resume()`, `stop()`, `finish()`, `state`, and `finished`, a promise of `true` at the end or `false` when it was stopped.

## Options

| Option | Default | |
| --- | --- | --- |
| `duration` | | In seconds |
| `delay` | `0` | In seconds |
| `ease` | `linear` | An easing of the package, or your own function |
| `repeat` | `0` | How many more times to play it. `Infinity` never ends |
| `yoyo` | `false` | Come back on every second play |
| `onUpdate`, `onComplete` | | Functions to call |
| `node` | | For `tweenValue`: stop when this node is destroyed |

[Read the guide](https://ineka-dev.github.io/engine/guide/tween)
