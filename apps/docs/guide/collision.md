---
description: Shapes, contacts, layers, rays and areas, and moveAndSlide for characters
---

# Collision

`@ineka/collision` tells you which nodes touch, what is around a point, and how far a character can move before a wall stops it.

<Example name="collision-coins" region="player" keys="Arrows move. Walls stop you, mud slows you down" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

```bash
npm install @ineka/collision
```

```ts
import { collisionPlugin } from '@ineka/collision'

engine.use(collisionPlugin())
```

The plugin finds contacts and moves nothing. Your systems react to them, or [`@ineka/physics`](./physics) does for falls and bounces.

## Give a node a shape

Add a `Collider`. It is a box or a circle, centered on the node:

```ts
import { Collider } from '@ineka/collision'
import { createNode, Transform } from '@ineka/engine'

createNode(engine, [Transform({ x: 100, y: 50 }), Collider({ width: 60, height: 20 })])
createNode(engine, [Transform({ x: 100, y: 200 }), Collider({ radius: 8 })])
```

The shape follows the position, rotation and scale of the node, and the ones of its parents. Move it away from the center with `offsetX` and `offsetY`. A circle with a different scale in `x` and `y` uses the largest one.

For a second shape, add a child node with its own `Collider`. A node never touches its parents or its children.

::: tip See the shapes
Open the [editor](./editor) and turn on the `Colliders` layer. It draws each shape over the game, so a box of the wrong size shows at once.
:::

## React to a contact

Read contacts from a `fixed-step` system. You give two sides, and each one is a trait or a single node:

```ts
import {
  forEachContact,
  forEachContactEnded,
  forEachContactStarted,
} from '@ineka/collision'
import { destroyNode } from '@ineka/engine'

engine.addSystem('fixed-step', (engine, delta) => {
  // They did not touch at the last step.
  forEachContactStarted(engine, Ball, Brick, (ball, brick) => {
    destroyNode(engine, brick)
  })

  // They touch, for as long as it lasts.
  forEachContact(engine, Player, Lava, (player) => {
    engine.get(Health).data.value[player] -= 10 * delta
  })

  // They no longer touch.
  forEachContactEnded(engine, Player, Shop, () => {
    closeShop()
  })
}, { name: 'reactions', after: ['collision', 'physics'] })
```

| You want | Use |
| --- | --- |
| Something once: a coin, a hit, a sound | `forEachContactStarted` |
| Something for as long as it lasts: lava, wind | `forEachContact` |
| To undo it: close a shop, leave a ladder | `forEachContactEnded` |
| A yes or a no | `isTouching(engine, player, Ladder)` |

The nodes come in the order of the sides you gave. Use `Collider` as a side to match any node: `forEachContact(engine, player, Collider, …)`.

::: warning Read contacts in fixed-step
Each `fixed-step` system sees a new contact one time. A `step` system runs once per frame, so it can see the same contact twice, or miss it.
:::

### Know where they touch

The callback of `forEachContact` and `forEachContactStarted` also receives the contact:

| Field | |
| --- | --- |
| `normalX`, `normalY` | The direction that moves the first node out of the second one |
| `depth` | How deep they are in each other, in pixels |
| `x`, `y` | Where they touch, in the world |
| `isSensor` | Whether one of the two is a sensor |

```ts
forEachContactStarted(engine, Ball, Wall, (ball, wall, contact) => {
  createSparks(contact.x, contact.y)
})
```

Read it inside the callback: its values change at each step.

### Destroy a node that touches something

You can create and destroy any node in these callbacks. The contacts of a destroyed node end at the next step, and the other node hears about it with `NO_NODE` (-1) in its place:

```ts
import { NO_NODE } from '@ineka/engine'

forEachContactEnded(engine, Player, Platform, (player, platform) => {
  if (platform === NO_NODE)
    console.log('The platform is gone')
})
```

## Choose what touches what

A **sensor** reports contacts but blocks nothing. The coins and the mud of the first game are sensors:

```ts
Collider({ radius: 8, isSensor: true })
```

**Layers** decide who meets whom. `layer` says what a node is, and `mask` what it can touch.

<Example name="collision-layers" region="layers" keys="Each ball only touches the ledges and the balls of its color" />

Two nodes touch when each one accepts the other. By default, a node is in layer `1` and accepts all the layers. A layer is one bit, so you combine them with `|` and exclude them with `~`:

```ts
const PLAYER = 1 << 1
const ENEMY = 1 << 2
const BULLET = 1 << 3

// Enemies go through each other.
Collider({ radius: 12, layer: ENEMY, mask: ~ENEMY })

// The bullets of the player hit enemies, and the walls in layer 1.
Collider({ radius: 3, layer: BULLET, mask: ENEMY | 1 })
```

::: warning Bullets that go through walls
A wall without a `layer` is in layer `1`. With `mask: ENEMY` alone, the bullet ignores it. Write `ENEMY | 1`.
:::

## Find what is around

You can also ask about a place, without any node there. This lamp sends 120 rays, and each one stops at the first wall:

<Example name="collision-raycast" region="rays" keys="Move the pointer to carry the lamp" />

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

`raycast` returns `node`, `x`, `y`, `normalX`, `normalY` and `distance`, or `null`. It skips a shape that contains the start of the line. A box for `queryArea` has a `width`, a `height` and, if you want, a `rotation`.

All three take the same options:

| Option | Default | |
| --- | --- | --- |
| `mask` | All the layers | The layers to find |
| `ignore` | | A node to leave out, such as the one that looks |
| `includeSensors` | `false` | Find sensors too |

They use the positions of the last fixed step. A node that you have just created is already there.

## Move a character

`moveAndSlide` moves a node by a distance, stops it at walls and makes it slide along them. A thin wall stops it at any speed.

```ts
const move = moveAndSlide(engine, player, speedX * delta, speedY * delta)
if (move.onFloor || move.onCeiling)
  speedY = 0
```

Call it in a `fixed-step` system with `before: 'collision'`. It returns what happened:

| Field | |
| --- | --- |
| `onFloor`, `onCeiling`, `onWall` | What stopped it. A slope of up to 45 degrees is a floor |
| `x`, `y` | How far the node has moved |
| `hits` | Each `node` it ran into, with `normalX` and `normalY` |

Two rules:

- **Keep a little gravity on the floor.** A character that does not move down does not feel the floor, and `onFloor` is false.
- **Do not give this node a `Velocity`.** `@ineka/physics` would move it as well.

A platform that moves into the character pushes it, but does not carry it along. For the bodies of `@ineka/physics`, the character is a wall: to push a crate, call [`applyImpulse`](./physics#push-a-body) on the nodes in `hits`.

[Move a player](./movement) and [Platformer player](./platformer) are two complete characters made with it.

## When a contact is missing

- **It moves too fast.** A node that moves more than its own size in one step can jump over a contact. Use `moveAndSlide`, a `Body` from `@ineka/physics`, or a `raycast` between the two positions.
- **It only stands next to it.** Two shapes side by side do not touch: they have to be a little in each other. `moveAndSlide` leaves a character that deep, so it does touch the wall that stops it.
- **Your system runs too early.** Contacts are found by the system named `collision`. A system that runs before it sees the contacts of the last step.
- **A layer refuses it.** Each of the two masks has to accept the other node.

Nodes that stay still cost almost nothing, so a level can have thousands of walls.
