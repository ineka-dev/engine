---
description: What Ineka is, what it costs in kB, and which games it fits
---

# What is Ineka?

Ineka is a small 2D game engine for TypeScript. You write your game in a code editor, run it in the browser, and open Ineka's own editor on top of the running game.

<Example name="breakout" keys="Arrows move the paddle, Space launches the ball" touch="ArrowLeft ArrowRight Space" code="false" />

## How it works

You describe a thing by listing its **traits**:

```ts
createNode(engine, [
  Brick(),
  Transform({ x: 320, y: 60 }),
  Shape({ width: 60, height: 18, color: '#2b90ff' }),
  Collider({ width: 60, height: 18 }),
])
```

Then you write **systems**, the rules for all the things that share a trait:

```ts
forEachContactStarted(engine, Ball, Brick, (ball, brick) => {
  destroyNode(engine, brick)
})
```

If you know entity component systems, this is one.

## What you get

- **A core of 9.8 kB**, compressed. You add [physics](./physics), a [camera](./camera) or [sound](./audio) when your game needs them. The game above weighs 25 kB, plus 140 kB for [PixiJS](https://pixijs.com).
- **An editor in the running game.** Press the wrench above, pause, and click a brick to change it. Your released game does not contain it.
- **Tests that play.** [`@ineka/test`](./testing) runs your game without a browser and presses its keys.
- **Tools for AI agents.** With [`@ineka/agent`](./agents), a coding agent plays your game and reads its state.

## Is it for you?

| Ineka fits | Look elsewhere |
| --- | --- |
| 2D games in a browser, and [3D games](./three) on flat ground | 3D with jumps and slopes: [Godot](https://godotengine.org) |
| You like to write code | You want to draw levels in a visual tool: Godot |
| Small teams, game jams, learning | A commercial release next month: [Phaser](https://phaser.io) |
| Up to a few thousand moving things | Joints or soft bodies |

::: warning A young project
Names and options can change between versions. Pin the version you use, and read the changelog before you update.
:::

## Start here

1. [Install Ineka](./installation).
2. [Build your first game](./tutorial).
3. Pick a recipe: [a player](./movement), [a platformer](./platformer), [enemies to shoot](./shooting).

If you know KAPLAY, Phaser, Godot or Unity, [find your words](./coming-from).
