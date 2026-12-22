---
description: "Four players to copy: eight directions, a ship, go to the pointer, one tile at a time"
---

# Move a player

Pick the movement that fits your game and copy its system. Each version below is complete and playable.

| Your game | Use |
| --- | --- |
| Seen from above: adventure, twin-stick, farming | [Eight directions](#eight-directions) |
| Space, cars, boats | [Turn and accelerate](#turn-and-accelerate) |
| Strategy, point and click, phones | [Go to the pointer](#go-to-the-pointer) |
| Puzzle, roguelike | [One tile at a time](#one-tile-at-a-time) |
| Seen from the side, with jumps | [Platformer player](./platformer) |

## Eight directions

<Example name="movement-top-down" region="player" keys="Arrows, WASD or a gamepad. Slide along the walls" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

`getActionVector` reads the keys and the stick, and a diagonal has the same speed as a straight line. If you add up the keys yourself, the player goes 41% faster in diagonal.

`moveAndSlide` stops at the walls and slides along them. The player needs a `Collider`. Add the system with `before: 'collision'`.

To define `Gameplay.move`, see [Actions](./input#actions).

::: tip Heavier or lighter
This player starts and stops at once. To give it weight, keep a speed in the trait and bring it closer to the one you want at each step: `speedX[id] += (wanted - speedX[id]) * (1 - 0.0001 ** delta)`. A number closer to 0 than `0.0001` reacts faster.
:::

## Turn and accelerate

<Example name="movement-ship" region="ship" keys="Left and right turn, up accelerates" touch="ArrowLeft ArrowRight ArrowUp" />

The ship keeps its speed when it turns. To stop, you turn around and accelerate the other way.

`0.5 ** delta` takes half of the speed away in one second, at any frame rate. Writing `speed *= 0.99` would slow the ship down more on a fast screen if you moved the system to `step`.

For a car, get rid of the slide: compute one `speed` and move along `rotation`.

## Go to the pointer

<Example name="movement-pointer" region="walker" keys="Press and hold: the circle follows" />

`pointer.world` is a position in the world, so this works with a camera. The same code reads a mouse and a finger.

The walker goes straight, through walls. Replace the last two lines with `moveAndSlide` to stop at them. To walk around a wall you need path finding, which Ineka does not have: a package such as [`pathfinding`](https://www.npmjs.com/package/pathfinding) works on a grid.

## One tile at a time

<Example name="movement-grid" region="player" keys="Arrows. Hold one to keep walking" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

The game thinks in columns and rows, and the tween is only for the eye. Look up the map before you move: you need no collision package here.

Keep `isMoving` short. At 0.13 seconds for each tile, the player feels fast. Above 0.2, it feels like walking in mud.

## Then follow the player

Add a [camera](./camera) if your world is bigger than the screen:

```ts
engine.use(cameraPlugin())
createNode(engine, [Camera({ target: getNodeRef(engine, player), smoothing: 0.1 })])
```
