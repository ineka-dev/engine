---
description: "Build a Breakout in six steps: input, collision, physics, scenes, score and lives"
---

# Your first game

You will build a Breakout in six short steps. You can play the game at the end of each one.

<Example name="breakout-6" keys="Arrows move, Space launches" touch="ArrowLeft ArrowRight Space" code="false" />

Before you start, [create a project](./installation). You also need a few more packages:

```bash
npm install @ineka/keyboard @ineka/collision @ineka/physics @ineka/scene @ineka/tween @ineka/camera
```

You write everything in `src/game.ts`. The view is 640 pixels wide and 360 high, with (0, 0) at the top left. `y` grows downwards.

## 1. A paddle that moves

Replace `src/game.ts` with this:

<Example name="breakout-1" keys="Left and right arrows" touch="ArrowLeft ArrowRight" />

`Paddle` is a **trait**: data for one kind of thing, here its speed. `createNode` makes a **node** from a list of traits. `Transform` holds its position, and `Shape` draws a rectangle centered on it.

`paddleSystem` is a **system**. The engine calls it for each node that has a `Transform` and a `Paddle`. It reads the keys and changes `x`, and `Math.max` with `Math.min` keep the paddle on the screen.

`delta` is the time since the last run, in seconds. The speed is 450 pixels per second, on any computer.

## 2. A ball that bounces

You could compute the bounces yourself. The collision and physics packages do it for you, so install their plugins at the top of `setup`:

```ts
import { Collider, collisionPlugin } from '@ineka/collision'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'

engine.use(collisionPlugin())
engine.use(physicsPlugin({ gravity: 0 }))
```

Give the paddle a `Collider({ width: 90, height: 14 })`, so that the ball can hit it. Then add a trait for the ball and a function for the walls, above `setup`:

```ts
const Ball = defineTrait({}, { name: 'Ball' })

function createWall(engine: Engine, x: number, y: number, width: number, height: number): void {
  createNode(engine, [Transform({ x, y }), Collider({ width, height })])
}
```

Create both in `setup`, after the paddle:

<Example name="breakout-2" region="ball" keys="The ball leaves through the bottom. Restart with the round arrow" touch="ArrowLeft ArrowRight" />

A `Collider` is a solid shape. A `Body` makes the node react when it hits one: with `bounce: 1` and `friction: 0`, the ball keeps all of its speed. `Velocity` is that speed, in pixels per second.

The walls have no `Shape`, so you don't see them. They are 100 pixels thick and stand out of the view.

::: tip Say who goes first
The paddle now matters to the physics, so add it before: `{ name: 'paddle', before: 'collision' }`. The ball then hits the paddle where you see it.
:::

## 3. Bricks that break

Another trait, and a loop:

<Example name="breakout-3" region="bricks" keys="Break a few bricks" touch="ArrowLeft ArrowRight" />

`Brick` has no data. It says what the node is, and that is what you need for the rule. Call `createBricks(engine)` in `setup`, then write the rule at the end:

```ts
engine.addSystem('fixed-step', (engine) => {
  forEachContactStarted(engine, Ball, Brick, (ball, brick) => {
    destroyNode(engine, brick)
  })
}, { name: 'rules', after: 'physics' })
```

Read it as a sentence: when a ball starts to touch a brick, destroy the brick. The rule runs after `physics`, because the ball has to bounce on the brick before it goes.

## 4. Aim and launch

The game is hard to enjoy so far, since you have no control over the ball. Two changes fix that.

First, the ball waits on the paddle until you press Space. Give `Ball` a field with `defineTrait({ isHeld: true }, { name: 'Ball' })`, start with a `Velocity()` of zero, and add this system:

<Example name="breakout-4" region="ball" keys="Space launches the ball" touch="ArrowLeft ArrowRight Space" />

A ball that falls under the screen goes back to the paddle, thanks to the first test. Notice that a boolean is stored as `0` or `1`.

Second, the place where the ball hits the paddle decides the angle. Add this to your rules:

```ts
// From -1 at the left end of the paddle to 1 at its right end.
forEachContactStarted(engine, Ball, Paddle, (ball, paddle) => {
  const { x } = engine.get(Transform).data
  shoot(engine, ball, (x[ball] - x[paddle]) / 45)
})
```

Add the new system after the rules, with `engine.addSystem('fixed-step', ballSystem, { name: 'ball', after: 'rules' })`.

Play it. You can now aim at the last brick, and miss it.

## 5. Score, lives, and a new game

To start again, you must remove all the nodes and create new ones. A **scene** does this for you: what you create in its `enter` function goes away when it ends.

Move the content of `setup` into a scene, and leave the plugins where they are:

```ts
const Level = defineScene({
  name: 'level',
  enter(engine) {
    // The paddle, the ball, the bricks, the walls and the systems
  },
})

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin())
  engine.use(physicsPlugin({ gravity: 0 }))

  void switchScene(engine, Level)
}
```

The score and the lives are two variables at the top of `enter`. A node with a `Text` shows them:

```ts
const score = 0
const lives = 3
const hud = createNode(engine, [
  Transform({ x: 24, y: 18 }),
  Text({ size: 14, color: '#9aa4b5', anchorX: 0 }),
])
function showScore(): void {
  engine.get(Text).data.text[hud] = `Score ${score}   Lives ${lives}`
}
showScore()
```

Your rules can now count:

<Example name="breakout-5" region="rules" keys="Lose three times: the game starts again" touch="ArrowLeft ArrowRight Space" />

`restartScene` clears the level and calls `enter` again. The variables start from 0 and 3, since `enter` creates them.

## 6. Make it feel good

Make each hit matter: the brick shrinks, sparks fly and the screen shakes.

<Example name="breakout-6" region="effects" keys="Compare it with the step before" touch="ArrowLeft ArrowRight Space" />

The brick loses its `Brick` and `Collider` traits first. It no longer counts and no longer stops the ball, but you still see it shrink. To change what a node is, change its traits.

Call `breakBrick(engine, brick)` in place of `destroyNode`, and shake the screen next to it:

```ts
shakeCamera(engine, { strength: 2, duration: 0.12 })
```

The shake needs a camera. Install `cameraPlugin()` with the others, and create one in the scene:

```ts
createNode(engine, [Camera(), Transform({ x: WIDTH / 2, y: HEIGHT / 2 })])
```

## Look inside

Click the wrench under the game, then click a brick. You can change its color, move it, or slow the game down to watch a bounce. Do the same in your own game with [the editor](./editor).

## Make it yours

Try one of these:

- **Faster and faster.** Turn `BALL_SPEED` into a variable of the scene, and add 2% at each brick.
- **Strong bricks.** Give `Brick` a field `hits`, and break the brick when it reaches 0.
- **Two balls.** Create a second one when the player breaks a gold brick. You will have to replace `activeNodes[0]` in the rules with a loop. [Queries](./queries) shows how.

[`apps/example`](https://github.com/ineka-dev/engine/tree/main/apps/example) in the repository is the same game, split into files, with sounds, a gamepad and the mouse. Read it to see how a bigger project fits together.

## The complete file

<Example name="breakout-6" game="false" />
