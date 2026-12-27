---
description: "Build a Breakout in four steps: input, physics, collisions, then a scene with score and lives"
---

# Your first game

Build a Breakout in four steps. The game runs at the end of each one.

<Example name="breakout" keys="Arrows move the paddle, Space launches the ball" touch="ArrowLeft ArrowRight Space" code="false" />

[Create a project](./installation), then add these packages:

```bash
npm install @ineka/keyboard @ineka/collision @ineka/physics @ineka/scene
```

You write everything in `src/game.ts`. The view is 640 by 360 pixels, with (0, 0) at the top left. `y` grows downwards.

## 1. Move a paddle

Start the file with these imports and constants:

```ts
import type { Engine } from '@ineka/engine'
import { Collider } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

const WIDTH = 640
const HEIGHT = 360
```

Add the paddle:

<Example name="breakout" region="paddle" game="false" />

End the file with `setup`, which starts the game:

```ts
export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  createPaddle(engine)
  engine.addSystem('fixed-step', paddleSystem, { name: 'paddle' })
}
```

Run it and press the arrow keys.

- `createNode` adds a **node** to the game. Its **traits** describe it: `Transform` places it, `Shape` draws it, and the ball will bounce on its `Collider`.
- `Paddle` is your own trait. It holds a speed.
- `paddleSystem` is a **system**. The engine calls it 60 times per second for each node with a `Transform` and a `Paddle`. `delta` is the time since the last call, in seconds.

## 2. Bounce a ball

Add these imports:

```ts
import type { NodeId } from '@ineka/engine'
import { collisionPlugin } from '@ineka/collision'
import { isKeyPressed } from '@ineka/keyboard'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'
```

The ball waits on the paddle until the player presses Space:

<Example name="breakout" region="ball" game="false" />

`Body` makes the ball react to colliders. With `bounce: 1` and `friction: 0`, it keeps all of its speed. `Velocity` is that speed, in pixels per second.

The walls stand outside the view, so they need no `Shape`:

<Example name="breakout" region="walls" game="false" />

Install the two plugins and create the new nodes:

```ts
export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 0 }))
  createPaddle(engine)
  createBall(engine)
  createWalls(engine)
  engine.addSystem('fixed-step', paddleSystem, { name: 'paddle', before: 'collision' })
  engine.addSystem('fixed-step', ballSystem, { name: 'ball', before: 'collision' })
}
```

`before: 'collision'` moves the paddle first, so the ball hits it where the player sees it. The bottom has no wall yet: when you lose the ball, reload the page.

## 3. Break bricks

<Example name="breakout" region="bricks" game="false" />

`Brick` has no data. It labels a node, so that a rule can find it. Import `destroyNode` from `@ineka/engine` and `forEachContactStarted` from `@ineka/collision`, then add this at the end of `setup`:

```ts
createBricks(engine)
engine.addSystem('fixed-step', () => {
  forEachContactStarted(engine, Ball, Brick, (_, brick) => {
    destroyNode(engine, brick)
  })
}, { name: 'rules', after: 'physics' })
```

The rule runs after `physics`, so the ball bounces on the brick before the brick goes.

::: details What happens during a hit?
The systems run in this order, 60 times per second:

```txt
paddle, ball   read the keys
collision      finds the nodes that touch
physics        bounces what touches, then moves what has a speed
rules          your code
```

A hit takes two steps. In the first, `physics` stops the ball at the surface of the brick. In the second, `collision` finds the contact, `physics` turns the speed around, and `rules` destroys the brick.
:::

## 4. Add a score and lives

To start again, you need to remove all the nodes and create new ones. A **scene** does this for you: when it ends, it removes what its `enter` function created.

Import `Text` from `@ineka/pixi`, and `defineScene`, `restartScene` and `switchScene` from `@ineka/scene`. Then move the content of `setup` into a scene:

<Example name="breakout" region="level" game="false" />

The rules do more now:

- The place where the ball hits the paddle decides its angle, so the player can aim.
- A lost ball costs a life and goes back to the paddle.
- `restartScene` calls `enter` again after the last life or the last brick.

`setup` keeps the plugins and starts the scene:

```ts
export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 0 }))
  void switchScene(engine, Level)
}
```

## Go further

- Add 2% to the speed of the ball at each brick.
- Give `Brick` a field `hits`, and destroy the brick when it reaches 0.
- Add a [tween](./tween) and a [camera shake](./camera) to each hit.
- Open [the editor](./editor) and move the bricks while you play.

[`apps/example`](https://github.com/ineka-dev/engine/tree/main/apps/example) is a bigger Breakout, split into files, with sounds, a gamepad and the mouse.
