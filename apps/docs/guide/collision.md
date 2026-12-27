---
description: Shapes, contacts, layers, moveAndSlide for characters, rays and areas, and how the engine finds what touches
---

# Collision

`@ineka/collision` tells you which nodes touch, what is around a point, and how far a character can move before a wall stops it.

<Example name="collision" region="player" keys="Arrows move. Get the coins. The gray area slows you down" try="replace 0.3 with 2" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

```bash
npm install @ineka/collision
```

```ts
import { collisionPlugin } from '@ineka/collision'

engine.use(collisionPlugin())
```

The plugin finds what touches, 60 times per second, and moves nothing. Your systems decide what happens. For things that fall and bounce by themselves, add [`@ineka/physics`](./physics).

::: tip Your game is in meters
The plugin expects a game in pixels, with about 100 pixels in a meter. If 1 is one meter in your game, as is common [in 3D](./three), install it with `collisionPlugin({ unitsPerMeter: 1 })`. Otherwise, characters stop 5 cm inside the walls, and a crowd takes longer to compute.
:::

## Give a node a shape

Add a `Collider`: a box or a circle, centered on the node, or an [outline](#follow-a-rock-or-a-cave).

```ts
import { Collider } from '@ineka/collision'

createNode(engine, [Transform({ x: 100, y: 50 }), Collider({ width: 60, height: 20 })])
createNode(engine, [Transform({ x: 100, y: 200 }), Collider({ radius: 8 })])
```

The shape follows the position, the rotation and the scale of the node, and the ones of its parents. For a second shape, add a child node with its own `Collider`. A node never touches its parents or its children.

::: tip See the shapes
Open the [editor](./editor) and turn on the `Colliders` layer. It draws each shape over the game, so you see at once when one is too big.
:::

## Follow a rock or a cave

A box around a rock stops the player in the air next to it. Give the corners of the rock instead, from the node and in order:

```ts
createNode(engine, [
  Transform({ x: 300, y: 200 }),
  Collider({ outline: [{ x: -50, y: 20 }, { x: -20, y: -25 }, { x: 10, y: -10 }, { x: 45, y: 20 }] }),
])
```

The line closes by itself, its inside is solid, and it can bend inwards. For a hole, give several loops: one that is inside of another one is a hole. This is a wall around a room:

```ts
Collider({ outline: [outerWall, innerWall] })
```

Characters, bodies, rays and searches all see the outline. Three things to know:

- **It is for scenery.** Two outlines do not touch each other. A `Body` with an outline can be `static` or `kinematic`. What falls and rolls needs a box or a circle.
- **To change it, give a new array.** The engine does not notice a point that you move in the old one.
- **Solid things that overlap need a node each.** A loop inside of another one is always a hole, whatever its direction. When the lines of one outline cross, the console tells you where.

Use one node per rock rather than one for the whole level. The engine then only looks at the ones that are close.

::: details How the engine uses an outline
It cuts the outline in convex pieces, once per array: nodes that share the same array share the result. A circle is compared with the edges and the corners, and a box with the pieces. The cuts between two pieces are inside of the rock, so nothing can catch on them.

When a crate stands in the corner of a room, it touches the floor and the wall of the same outline. This is one contact for your systems, with the deeper side in `normalX` and `normalY`. Physics uses both sides.

Measured on a map with 120 rocks and wrecks and 2400 edges, on a desktop computer: 4 µs for a `moveAndSlide`, and 4 µs for a ray of 12 meters.
:::

## React to a contact

A **contact** is a pair of nodes that touch. Read contacts from a `fixed-step` system. You give two sides, and each one is a trait or a single node:

```ts
import { forEachContact, forEachContactStarted } from '@ineka/collision'

engine.addSystem('fixed-step', (engine, delta) => {
  // They did not touch at the last step.
  forEachContactStarted(engine, Player, Coin, (player, coin) => {
    destroyNode(engine, coin)
  })

  // They touch, for as long as it lasts.
  forEachContact(engine, Player, Lava, (player) => {
    engine.get(Health).data.value[player] -= 10 * delta
  })
}, { name: 'reactions', after: ['collision', 'physics'] })
```

| You want | Use |
| --- | --- |
| Something once: a coin, a hit, a sound | `forEachContactStarted` |
| Something for as long as it lasts: lava, wind | `forEachContact` |
| To undo it: close a shop, leave a ladder | `forEachContactEnded` |
| A yes or a no | `isTouching(engine, player, Ladder)` |

Use `Collider` as a side to match any node.

The callbacks of the first two also receive the contact. It holds where the nodes touch (`x`, `y`), how deep they are in each other (`depth`), and the direction that moves the first one out of the second one (`normalX`, `normalY`).

You can destroy any node in a callback. The other node hears about it at the next step, from `forEachContactEnded`, with `NO_NODE` in place of the one that is gone.

::: warning A sound plays twice, or not at all
You read the contacts in a `step` system. It runs once per frame, so it can see a new contact twice, or miss it. Each `fixed-step` system sees it one time.
:::

## Choose what touches what

A **sensor** reports contacts and blocks nothing. The coins and the gray area are sensors:

```ts
Collider({ radius: 8, isSensor: true })
```

**Layers** decide who meets whom. `layer` says what a node is, and `mask` says what it can touch. Both are numbers whose bits are the layers: `|` adds layers together, and `~` means "all but these".

```ts
const ENEMY = 1 << 1
const BULLET = 1 << 2

// Enemies go through each other.
Collider({ radius: 12, layer: ENEMY, mask: ~ENEMY })

// Bullets hit enemies, and the walls in layer 1.
Collider({ radius: 3, layer: BULLET, mask: ENEMY | 1 })
```

Two nodes touch when each one accepts the other. By default, a node is in layer `1` and accepts everything. With `mask: ENEMY` alone, the bullets would go through the walls.

## Move a character

`moveAndSlide` moves a node by a distance, stops it at walls and makes it slide along them. A thin wall stops it at any speed.

```ts
const move = moveAndSlide(engine, player, speedX * delta, speedY * delta)
if (move.onFloor || move.onCeiling)
  speedY = 0
```

Call it in a `fixed-step` system with `before: 'collision'`. The result also has `onWall`, how far the node has moved (`x`, `y`), and the nodes that it ran into (`hits`). A slope of up to 45 degrees is a floor.

- **Keep a little gravity on the floor.** A character that does not move down does not feel the floor, and `onFloor` is false.
- **Do not give this node a `Velocity`.** `@ineka/physics` would move it as well.
- **Carry it yourself.** A platform that moves into the character pushes it, but does not take it along.

To push a crate, call [`applyImpulse`](./physics#push-a-body) on the nodes in `hits`. [Move a player](./movement) and [Platformer player](./platformer) use this function.

::: details Why a fast player does not cross a thin wall
The usual way is to move first, then to look for an overlap. At 6000 pixels per second, a player moves 100 pixels per step and never overlaps a wall of 20.

`moveAndSlide` computes the hit before it moves anything:

1. **Push out.** If something has moved into the node, it leaves the deepest overlap first, up to 4 times.
2. **Sweep.** For each shape on the way, it solves for the time of the hit, from 0 to 1. For two boxes, this is the separating axis test on 4 axes, with a start and an end time on each.
3. **Slide.** It goes to the first hit, removes the part of the movement that points into the wall, and sweeps again with what is left, up to 4 times. It stops in a corner, where the slide would go back into the previous wall.

A character stops 0.05 pixel inside the wall, which keeps the contact alive from one step to the next. Boxes that only overlap by the tip of a corner, by less than 0.08 pixel, do not touch. This lets a character run over a row of tiles without hitting their seams. `unitsPerMeter` scales both: with 1, a character stops half a millimeter inside the wall.

One call takes 1 to 2 µs in a level of 1000 walls. It does not climb stairs, and does not sweep rotation. The source is in [`character.ts`](https://github.com/ineka-dev/engine/blob/main/packages/collision/src/character.ts), 140 lines that you can copy and change.
:::

## Find what is around

You can also ask about a place, without any node there:

| You want | Use |
| --- | --- |
| The nodes under the pointer | `queryPoint` |
| The nodes in a circle or a box: an explosion, a sword | `queryArea` |
| The first node on a line: a laser, what an enemy sees | `raycast` |

```ts
import { queryArea, queryPoint, raycast } from '@ineka/collision'

const [clicked] = queryPoint(engine, x, y)

for (const enemy of queryArea(engine, { x, y, radius: 80 }, { mask: ENEMY }))
  destroyNode(engine, enemy)

// Does the enemy see the player, or is there a wall between them?
const hit = raycast(engine, enemyX, enemyY, playerX, playerY, { ignore: enemy })
const canSeePlayer = hit?.node === player
```

`raycast` returns the `node`, the place of the hit, the `normalX` and `normalY` of the surface and the `distance`, or `null`. It skips a shape that contains the start of the line.

All three take a `mask` and a node to `ignore`. They leave out sensors, unless you add `includeSensors: true`. They use the positions of the last fixed step, and a node that you have just created is already there.

::: details How the engine finds neighbors, and what it costs
Testing each pair of 10,000 nodes would take 50 million tests per step. The engine keeps one grid per size of shape. The cells of the first grid are 16 pixels wide, or 16 cm in a game in meters, and they double from one grid to the next. A shape goes in the first grid whose cells are at least as big as it is, in the single cell that holds its center. It then sticks out by half a cell at most, so a search knows how far to look.

This is why there is no cell size to configure. A moving node only changes the grid when it changes cell, and there is no tree to balance. The cells are in a hash table made of `Int32Array`, so the world has no limits.

At each step, the engine looks for new contacts only around the nodes that changed. Measured with Node.js on a desktop computer (Ryzen 7 7800X3D):

| | |
| --- | --- |
| One step with 10,000 walls that stay still | 0.7 ms |
| One step with 1000 moving circles | 0.5 ms |
| A ray of 700 pixels, 1000 walls over 6000 by 6000 pixels | 1.2 µs |
| The same ray in a map full of tiles of 40 pixels | 30 µs |

Give a long wall one big `Collider` instead of one per tile. The source is in [`Grid.ts`](https://github.com/ineka-dev/engine/blob/main/packages/collision/src/Grid.ts). To write your own search, start from `engine.context.collision`: its `search` and `sweep` are what these functions and `@ineka/physics` use.
:::

## When a contact is missing

- **It moves too fast.** A node that moves more than its own size in one step can jump over a contact. Use `moveAndSlide`, a `Body` from `@ineka/physics`, or a `raycast` between the two positions.
- **It only stands next to it.** Two shapes side by side do not touch: they have to be a little in each other. `moveAndSlide` leaves a character that deep.
- **Your system runs too early.** The system named `collision` finds the contacts. A system that runs before it sees the contacts of the last step.
- **A layer refuses it.** Each of the two masks has to accept the other node.
