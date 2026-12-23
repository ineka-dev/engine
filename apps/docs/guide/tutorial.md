---
description: "Build a Breakout in four steps: input, physics, collisions, then a scene with score and lives"
---

# Your first game

You will build a Breakout in four steps, and you can run it at the end of each one.

<Example name="breakout" keys="Arrows move the paddle, Space launches the ball" touch="ArrowLeft ArrowRight Space" code="false" />

[Create a project](./installation) first, then add the packages of this game:

```bash
npm install @ineka/keyboard @ineka/collision @ineka/physics @ineka/scene
```

You write everything in `src/game.ts`. The view is 640 pixels wide and 360 high, with (0, 0) at the top left. `y` grows downwards.

## 1. A paddle that moves

Replace `src/game.ts` with these imports and constants:

```ts
import type { Engine } from '@ineka/engine'
import { Collider } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

const WIDTH = 640
const HEIGHT = 360
```

Add the paddle below:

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

- `createNode` puts a thing in the game: a **node**. You describe it with a list of **traits**. `Transform` is its position, `Shape` draws it, and `Collider` is what the ball will bounce on.
- `Paddle` is a trait of your own. It holds a speed.
- `paddleSystem` is a **system**. The engine calls it 60 times per second, for each node that has a `Transform` and a `Paddle`.
- `delta` is the time since the last run, in seconds. The paddle moves 450 pixels per second.

## 2. A ball that bounces

Add these names to your imports:

```ts
import type { NodeId } from '@ineka/engine'
import { collisionPlugin } from '@ineka/collision'
import { isKeyPressed } from '@ineka/keyboard'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'
```

The ball waits on the paddle until the player presses Space:

<Example name="breakout" region="ball" game="false" />

A `Body` makes a node react when it hits a `Collider`. With `bounce: 1` and `friction: 0`, the ball keeps all of its speed. `Velocity` is that speed, in pixels per second, and `Body` adds it to the node for you.

The ball needs walls. They have no `Shape`, because they stand out of the view:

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

`before: 'collision'` moves the paddle first, so that the ball hits it where the player sees it. There is no wall at the bottom. When the ball is gone, reload the page.

## 3. Bricks that break

<Example name="breakout" region="bricks" game="false" />

`Brick` has no data. It says what the node is, and a rule can use that. Import `destroyNode` from `@ineka/engine` and `forEachContactStarted` from `@ineka/collision`, then add this at the end of `setup`:

```ts
createBricks(engine)
engine.addSystem('fixed-step', () => {
  forEachContactStarted(engine, Ball, Brick, (_, brick) => {
    destroyNode(engine, brick)
  })
}, { name: 'rules', after: 'physics' })
```

When a ball starts to touch a brick, the brick is destroyed. The rule runs after `physics`, because the ball has to bounce on the brick before the brick goes.

::: details What happens between the hit and the broken brick?
In each fixed step of 1/60 of a second, the systems run in this order:

```txt
paddle, ball   read the keys
collision      finds the pairs of nodes that touch
physics        bounces what touches, then moves what has a speed
rules          your code
```

A hit takes two steps. In the first one, `physics` moves the ball and stops it at the surface of the brick, even if its speed would carry it to the other side. In the second one, `collision` finds that the two nodes touch, `physics` turns the speed around, and `rules` destroys the brick.

If your rule ran between `collision` and `physics`, the brick would be gone before the bounce, and the ball would go straight on.

`forEachContactStarted` gives each pair once, at the step where the contact begins. To print the order of your systems, use `engine.systems.map(system => system.name)`.
:::

## 4. Score, lives and a new game

To start again, you must remove all the nodes and create new ones. A **scene** does this for you: what its `enter` function creates goes away when the scene ends.

Import `Text` from `@ineka/pixi`, and `defineScene`, `restartScene` and `switchScene` from `@ineka/scene`. Then move the content of `setup` into a scene:

<Example name="breakout" region="level" game="false" />

The rules have grown:

- The place where the ball hits the paddle decides its angle, so the player can aim.
- A ball that falls costs a life and goes back to the paddle. A boolean is stored as `0` or `1`: you write `isHeld[ball] = 1`.
- `restartScene` calls `enter` again after the last life or the last brick. The score starts from 0, since `enter` creates it.

`setup` keeps the plugins and starts the scene:

```ts
export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 0 }))
  void switchScene(engine, Level)
}
```

::: details Why not let the physics choose the angle?
With a bounce of 1 and no friction, the ball leaves the paddle at the angle it came with, and the player cannot aim.

`shoot` replaces the result of the physics, since the rules run after it. The speed is exactly `BALL_SPEED` after each hit on the paddle, so rounding errors do not add up. The centers are 52 pixels apart at most when the two touch, so the angle stays under `52 / 45 = 1.16` radians, or 66 degrees. The ball always goes up, and cannot bounce from wall to wall forever.
:::

## Go further

Press the wrench under the game at the top of this page, then click a brick to change its color or move it. You can do the same in your own game with [the editor](./editor).

Then try one of these changes:

- Add 2% to the speed of the ball at each brick.
- Give `Brick` a field `hits`, and destroy the brick when it reaches 0.
- Make each hit visible with a [tween](./tween) and a [camera shake](./camera).

[`apps/example`](https://github.com/ineka-dev/engine/tree/main/apps/example) in the repository is a Breakout split into files, with sounds, a gamepad and the mouse. Read it to see how a bigger project fits together.
