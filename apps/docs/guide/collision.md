---
description: Shapes, contacts, layers, moveAndSlide for characters, rays and areas, and how the engine finds what touches
---

# Collision

`@ineka/collision` tells you which nodes touch, what is around a point, and how far a character can move before a wall stops it.

<Example name="collision" region="player" keys="Arrows move. Get the coins. The orange area slows you down" try="replace 0.3 with 2" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

```bash
npm install @ineka/collision
```

```ts
import { collisionPlugin } from '@ineka/collision'

engine.use(collisionPlugin())
```

The plugin finds what touches, 60 times per second. Your systems decide what happens. For things that fall and bounce, add [`@ineka/physics`](./physics).

::: tip Is your game in meters?
The plugin expects pixels. If 1 is one meter in your game, as is common [in 3D](./three), use `collisionPlugin({ unitsPerMeter: 1 })`, or characters stop 5 cm inside the walls.
:::

## Give a node a shape

A `Collider` is a box or a circle centered on the node, or an [outline](#follow-a-rock-or-a-cave):

```ts
import { Collider } from '@ineka/collision'

createNode(engine, [Transform({ x: 100, y: 50 }), Collider({ width: 60, height: 20 })])
createNode(engine, [Transform({ x: 100, y: 200 }), Collider({ radius: 8 })])
```

The shape follows the position, rotation and scale of the node. For a second shape, add a child node with its own `Collider`. A node does not touch its parents or its children.

To see the shapes over the game, turn on the `Colliders` layer in the [editor](./editor).

## Follow a rock or a cave

Give the corners of the rock, in order and counted from the node:

```ts
createNode(engine, [
  Transform({ x: 300, y: 200 }),
  Collider({ outline: [{ x: -50, y: 20 }, { x: -20, y: -25 }, { x: 10, y: -10 }, { x: 45, y: 20 }] }),
])
```

The line closes by itself, and it can bend inwards. A loop inside another one is a hole. This is a wall around a room:

```ts
Collider({ outline: [outerWall, innerWall] })
```

- **Outlines are for scenery.** Two of them do not touch each other, and a `Body` with an outline can be `static` or `kinematic`.
- **To change one, give a new array.** The engine does not notice a point that you move in the old one.
- **Solid things that overlap need a node each.** If the lines of one outline cross, the console tells you where.

Use one node per rock. The engine then looks at the ones that are close.

::: details How does the engine use an outline?
It cuts the outline in convex pieces, once per array. The cuts are inside the rock, so nothing can catch on them.

A crate in the corner of a room touches the floor and the wall of the same outline. Your systems get one contact, with the deeper side in `normalX` and `normalY`. Physics uses both sides.

On a map with 120 rocks and 2,400 edges, on a desktop computer, a `moveAndSlide` takes 4 µs, and so does a ray of 12 meters.
:::

## React to a contact

A **contact** is a pair of nodes that touch. You give two sides, and each one is a trait or a single node:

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

The callbacks of the first two also receive the contact: where the nodes touch (`x`, `y`), how deep they are (`depth`), and the direction that moves the first one out of the second (`normalX`, `normalY`).

You can destroy any node in a callback. `forEachContactEnded` then gives `NO_NODE` in place of the one that is gone.

::: warning Read contacts in fixed-step
A `step` system runs once per frame. It can see a new contact twice, or miss it.
:::

## Choose what touches what

A **sensor** reports contacts and blocks nothing. The coins and the orange area are sensors:

```ts
Collider({ radius: 8, isSensor: true })
```

**Layers** decide who meets whom. `layer` says what a node is, and `mask` says what it can touch:

```ts
const ENEMY = 1 << 1
const BULLET = 1 << 2

// Enemies go through each other.
Collider({ radius: 12, layer: ENEMY, mask: ~ENEMY })

// Bullets hit enemies, and the walls in layer 1.
Collider({ radius: 3, layer: BULLET, mask: ENEMY | 1 })
```

`|` adds layers together, and `~` means "all but these". Two nodes touch when each one accepts the other. By default, a node is in layer `1` and accepts everything.

## Move a character

`moveAndSlide` moves a node, stops it at walls and makes it slide along them. A thin wall stops it at any speed:

```ts
const move = moveAndSlide(engine, player, speedX * delta, speedY * delta)
if (move.onFloor || move.onCeiling)
  speedY = 0
```

Call it in a `fixed-step` system with `before: 'collision'`. The result also has `onWall`, how far the node has moved (`x`, `y`), and the nodes it ran into (`hits`). A slope of up to 45 degrees is a floor.

- **Keep a little gravity on the floor.** `onFloor` is false for a character that does not move down.
- **Give this node no `Velocity`.** `@ineka/physics` would move it as well.
- **Carry it yourself.** A platform pushes the character, and does not take it along.

To push a crate, call [`applyImpulse`](./physics#push-a-body) on the nodes in `hits`. [Move a player](./movement) and [Platformer player](./platformer) use this function.

::: details Why does a fast player not cross a thin wall?
`moveAndSlide` computes the hit before it moves anything:

1. **Push out.** If something has moved into the node, the node leaves the deepest overlap first.
2. **Sweep.** For each shape on the way, it solves for the time of the hit.
3. **Slide.** It goes to the first hit, removes the part of the movement that points into the wall, and sweeps again with what is left, up to 4 times.

A character stops 0.05 pixel inside the wall, which keeps the contact alive. Boxes that overlap by less than 0.08 pixel at a corner do not touch, so a character runs over a row of tiles without hitting their seams. `unitsPerMeter` scales both.

One call takes 1 to 2 µs in a level of 1,000 walls. It does not climb stairs or sweep rotation. The source, [`character.ts`](https://github.com/ineka-dev/engine/blob/main/packages/collision/src/character.ts), is short enough to copy and change.
:::

## Find what is around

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

All three take a `mask`, and leave out sensors unless you add `includeSensors: true`. With `ignore`, you leave out a node, a list of nodes, or what a function chooses: `{ ignore: node => owner[node] === tank }`.

::: details How does the engine find neighbors, and what does it cost?
It keeps one grid per size of shape. The cells of the first grid are 16 pixels wide, and they double from one grid to the next. A shape goes in the first grid whose cells are at least as big as it is. You have no cell size to configure, and the world has no limits.

At each step, the engine looks for new contacts around the nodes that changed. Measured on a Ryzen 7 7800X3D:

| | |
| --- | --- |
| One step with 10,000 walls that stay still | 0.7 ms |
| One step with 1,000 moving circles | 0.5 ms |
| A ray of 700 pixels, 1,000 walls over 6,000 by 6,000 pixels | 1.2 µs |
| The same ray in a map full of tiles of 40 pixels | 30 µs |

Give a long wall one big `Collider` in place of one per tile. To write your own search, start from `engine.context.collision`.
:::

## When a contact is missing

- **It moves too fast.** A node that moves more than its own size in one step can jump over a contact. Use `moveAndSlide`, a `Body`, or a `raycast` between the two positions.
- **It stands next to it.** Two shapes side by side do not touch: they have to overlap a little.
- **Your system runs too early.** Before the system named `collision`, you read the contacts of the last step.
- **A layer refuses it.** Each of the two masks has to accept the other node.
