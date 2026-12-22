# Collision

`@ineka/collision` finds which nodes touch. It moves nothing by itself: your systems react to it, or [`@ineka/physics`](./physics) does.

```ts
import { collisionPlugin } from '@ineka/collision'

engine.use(collisionPlugin())
```

---

## 1. Give Nodes a Shape

Add a `Collider` to a node. It is a box or a circle, centered on the node:

```ts
import { Collider } from '@ineka/collision'
import { createNode, Transform } from '@ineka/engine'

createNode(engine, [Transform({ x: 100, y: 50 }), Collider({ width: 60, height: 20 })])
createNode(engine, [Transform({ x: 100, y: 200 }), Collider({ radius: 8 })])
```

The shape follows the node: its position, rotation and scale, and the ones of its parents. Use `offsetX` and `offsetY` when it is not centered.

A node never touches the nodes it is attached to, so you can put a second shape on a child.

To see all the shapes, turn on the `Colliders` layer in the [editor](./editor).

---

## 2. React to Contacts

Read the contacts from a `fixed-step` system. Each side is a trait, or one node:

```ts
import { forEachContact, forEachContactEnded, forEachContactStarted } from '@ineka/collision'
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
  forEachContactEnded(engine, Player, Shop, (player) => {
    closeShop()
  })
}, { name: 'reactions', after: ['collision', 'physics'] })
```

With [`@ineka/physics`](./physics), always react after `physics`: a brick that is destroyed before it is a brick that the ball goes through. Without it, the name does nothing.

Use `Collider` as a trait to get anything: `forEachContact(engine, player, Collider, ...)`.

For a simple question, use `isTouching`:

```ts
if (isTouching(engine, player, Ladder)) { /* ... */ }
```

You can create and destroy any node in these callbacks. When a node is destroyed, its contacts end at the next step. The other node is told with `NO_NODE` (-1) in place of the destroyed one:

```ts
forEachContactEnded(engine, Player, Platform, (player, platform) => {
  if (platform === NO_NODE)
    console.log('The platform is gone')
})
```

The callback of the first two also gets the contact:

| Field | |
| --- | --- |
| `normalX`, `normalY` | The direction that moves the first node out of the second one |
| `depth` | How deep they are in each other, in pixels |
| `x`, `y` | Where they touch, in the world |
| `isSensor` | Whether one of the two is a sensor |

Read it inside of the callback: its values change at each step.

**Rule of Thumb:** Read contacts in `fixed-step` systems only. Each one sees a new contact exactly once. A `step` system could see it twice, or not at all.

---

## 3. Choose What Touches What

A **sensor** reports contacts but blocks nothing. Use it for coins and trigger zones:

```ts
Collider({ radius: 8, isSensor: true })
```

**Layers** say what a node is, and its `mask` what it can touch. Two nodes touch when each one accepts the other. By default, everything touches everything.

```ts
const PLAYER = 1 << 1
const ENEMY = 1 << 2
const BULLET = 1 << 3

// Enemies go through each other.
Collider({ radius: 12, layer: ENEMY, mask: ~ENEMY })

// The bullets of the player only hit enemies.
Collider({ radius: 3, layer: BULLET, mask: ENEMY })
```

A wall without a layer is in layer `1`. A mask of `ENEMY` alone goes through it: write `ENEMY | 1` to hit both.

---

## 4. Find Nodes

```ts
import { queryArea, queryPoint, raycast } from '@ineka/collision'

// What is under the pointer?
const [clicked] = queryPoint(engine, x, y)

// An explosion.
for (const enemy of queryArea(engine, { x, y, radius: 80 }, { mask: ENEMY }))
  destroyNode(engine, enemy)

// Does the enemy see the player, or is there a wall between them?
const hit = raycast(engine, enemyX, enemyY, playerX, playerY, { ignore: enemy })
const canSeePlayer = hit?.node === player
```

`raycast` returns the first node on the line, with `x`, `y`, `normalX`, `normalY` and `distance`, or `null`. A shape that contains the start of the line is not hit.

All three take the same options: `mask` for the layers to find, `ignore` to leave out a node, and `includeSensors`, because sensors are left out by default.

They use the positions of the last fixed step. New nodes are found at once.

---

## 5. Move a Character

`moveAndSlide` moves a node, stops it at walls, and makes it slide along them. It does not go through thin walls, even when it is very fast.

```ts
import { Collider, collisionPlugin, moveAndSlide } from '@ineka/collision'
import { defineSystem, defineTrait } from '@ineka/engine'
import { isKeyDown, isKeyPressed } from '@ineka/keyboard'

const Player = defineTrait({ speedY: 0 }, { name: 'Player' })

const playerSystem = defineSystem([Player], (engine, delta, id, player) => {
  const { speedY } = player.data
  let speedX = 0
  if (isKeyDown(engine, 'LEFT'))
    speedX -= 200
  if (isKeyDown(engine, 'RIGHT'))
    speedX += 200
  speedY[id] += 1200 * delta

  const move = moveAndSlide(engine, id, speedX * delta, speedY[id] * delta)
  if (move.onFloor || move.onCeiling)
    speedY[id] = 0
  if (move.onFloor && isKeyPressed(engine, 'SPACE'))
    speedY[id] = -500
})

engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
```

The result also has `onWall`, the distance really moved in `x` and `y`, and what was hit in `hits`. It is the right tool for the player of a platformer or a top-down game. Always apply a little gravity, even on the floor: a character that does not move down does not feel the floor.

Do not give a `Velocity` to this node: `@ineka/physics` would move it as well.

A platform that moves into the character pushes it, but does not carry it along. For the bodies of `@ineka/physics`, the character is a wall: to push a crate, call `applyImpulse` on the nodes in `hits`.

---

## Good to Know

- The system is named `collision` and runs in `fixed-step`. It finds contacts where the nodes are at that moment.
- Nodes that do not move cost almost nothing: thousands of walls are fine.
- Two shapes side by side do not touch. They touch once they are a little in each other, which is where `moveAndSlide` leaves a character: it does touch the wall that stops it.
- A node that moves more than its own size in one step can jump over a contact. Use a `Body` from `@ineka/physics`, `moveAndSlide`, or a `raycast` between the two positions.
- Shapes are boxes and circles. A circle with a different scale in `x` and `y` uses the largest one.
