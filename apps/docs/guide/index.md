---
description: What Ineka is, what it costs in kB, and which games it fits
---

# What is Ineka?

Ineka is a small 2D game engine for TypeScript. You write your game in a code editor, run it in a browser, and open the engine's own editor on top of the running game.

<Example name="breakout-6" keys="Arrows move the paddle, Space launches the ball" touch="ArrowLeft ArrowRight Space" code="false" />

You will build this game in [Your first game](./tutorial). It takes one file of 175 lines.

## The idea

You describe a thing by listing what it has:

```ts
createNode(engine, [
  Transform({ x: 320, y: 180 }),
  Shape({ width: 40, height: 40, color: 'tomato' }),
  Collider({ width: 40, height: 40 }),
  Velocity({ y: 60 }),
])
```

You then write rules for all the things that share a list:

```ts
forEachContactStarted(engine, Bullet, Enemy, (bullet, enemy) => {
  destroyNode(engine, enemy)
})
```

Other engines call this an entity component system. Here you deal with three words: nodes, traits and systems. [Nodes, traits and systems](./concepts) explains them with three small games.

## What you get

- **An engine core of 8.5 kB** (compressed). You add a package when your game needs it: [physics](./physics), [camera](./camera), [sound](./audio), [scenes](./scenes). The Breakout above weighs 27 kB, plus 148 kB for [PixiJS](https://pixijs.com), which draws it.
- **An editor in the running game.** Press the wrench under the game above. You can pause, click a brick, change its values and see the result at once. Your released game does not contain it.
- **Tests that play.** [`@ineka/test`](./testing) runs your game without a browser, presses keys and reads values. The site you are reading tests each of its examples this way.
- **Tools for AI agents.** With [`@ineka/agent`](./agents), a coding agent can play your game, look at it and read its state.

## Is it for you?

| Ineka fits | Look elsewhere |
| --- | --- |
| 2D games in a browser | 3D: try [three.js](https://threejs.org) or [Godot](https://godotengine.org) |
| You like to write code and use npm packages | You want to draw levels in a visual tool: Godot has one |
| Small teams, game jams, learning how engines work | A commercial release next month: [Phaser](https://phaser.io) has ten years of answers online |
| Hundreds or a few thousands of moving things | Joints, polygon shapes or soft bodies |

::: warning A young project
Ineka is a passion project with one main author. Names and options can still change between versions, so pin the version you use and read the changelog before you update.
:::

## Start here

1. [Install it](./installation). You see something turn on the screen in five minutes.
2. [Build your first game](./tutorial).
3. Pick a recipe: [a player](./movement), [a platformer](./platformer), [enemies to shoot](./shooting).

You already know KAPLAY, Phaser, Godot or Unity? [Find your words again](./coming-from).
