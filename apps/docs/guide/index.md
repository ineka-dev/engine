---
description: What Ineka is, what it costs in kB, and which games it fits
---

# What is Ineka?

Ineka is a small 2D game engine for TypeScript. You write your game in a code editor, run it in a browser, and open the engine's own editor on top of the running game.

<Example name="breakout" keys="Arrows move the paddle, Space launches the ball" touch="ArrowLeft ArrowRight Space" code="false" />

You will build this game in [Your first game](./tutorial).

## The idea

You describe a thing by listing what it has:

```ts
createNode(engine, [
  Brick(),
  Transform({ x: 320, y: 60 }), // Where it is
  Shape({ width: 60, height: 18, color: '#ff6f61' }), // What it looks like
  Collider({ width: 60, height: 18 }), // What the ball bounces on
])
```

You then write rules for all the things that share a trait:

```ts
forEachContactStarted(engine, Ball, Brick, (ball, brick) => {
  destroyNode(engine, brick)
})
```

Other engines call this an entity component system. Ineka uses three words for it, which [Nodes, traits and systems](./concepts) explains.

## What you get

- **An engine core of 9.8 kB** (compressed). You add a package when your game needs it: [physics](./physics), [camera](./camera), [sound](./audio), [scenes](./scenes). The game above weighs 25 kB, plus about 140 kB for [PixiJS](https://pixijs.com), which draws it.
- **An editor in the running game.** Press the wrench under the game above. You can pause, click a brick and change its values. Your released game does not contain the editor.
- **Tests that play.** [`@ineka/test`](./testing) runs your game without a browser, presses keys and reads values.
- **Tools for AI agents.** With [`@ineka/agent`](./agents), a coding agent can play your game, look at it and read its state.

::: details Which parts can you replace?
All of them except `@ineka/engine`, which holds the nodes, the traits and the loop. It draws nothing and reads no key, so it also runs in Node.js.

Each other package is a plugin that adds systems to the loop. The renderer sets one object, [`engine.context.view`](https://github.com/ineka-dev/engine/blob/main/packages/engine/src/types/view.ts). The camera, the pointer and the editor only talk to that object, so another renderer can take the place of `@ineka/pixi`. An input package registers its device in `engine.inputs`, where the [actions](./input#actions) and the tests find it.

The cost is a longer `main.ts`: you install and plug in each part yourself.
:::

## Is it for you?

| Ineka fits | Look elsewhere |
| --- | --- |
| 2D games in a browser, and [3D ones](./three) that play on flat ground | 3D games with jumps, slopes or flight: try [Godot](https://godotengine.org) |
| You like to write code and use npm packages | You want to draw levels in a visual tool: Godot has one |
| Small teams, game jams, learning how engines work | A commercial release next month: [Phaser](https://phaser.io) has ten years of answers online |
| Hundreds or a few thousands of moving things | Joints, polygon shapes or soft bodies |

::: warning A young project
Ineka has one main author. Names and options can still change between versions, so pin the version you use and read the changelog before you update.
:::

## Start here

1. [Install it](./installation).
2. [Build your first game](./tutorial).
3. Pick a recipe: [a player](./movement), [a platformer](./platformer), [enemies to shoot](./shooting).

If you know KAPLAY, Phaser, Godot or Unity, [find your words again](./coming-from).
