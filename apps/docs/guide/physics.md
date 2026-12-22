---
description: Speed, gravity, bounces, pushes, and when to use moveAndSlide in its place
---

# Physics

`@ineka/physics` gives nodes a speed, and makes them fall, push each other and bounce.

<Example name="physics-explosion" region="explosion" keys="Click to set off an explosion" />

It needs [`@ineka/collision`](./collision), which finds what touches:

```bash
npm install @ineka/collision @ineka/physics
```

```ts
import { collisionPlugin } from '@ineka/collision'
import { physicsPlugin } from '@ineka/physics'

engine.use(collisionPlugin())
engine.use(physicsPlugin({ gravity: 1000 }))
```

Gravity is in pixels per second squared, and 1000 is the default. Use `gravity: 0` for a game seen from above, or `{ x, y }` for another direction. You can change it during the game with `engine.context.physics.gravity.y = 500`.

## Move a node in a straight line

`Velocity` is a speed in pixels per second. A node that only has this goes through everything, and gravity does not pull it:

```ts
import { createNode, Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'

const bullet = createNode(engine, [Transform({ x: 100 }), Velocity({ x: 0, y: -600 })])

engine.get(Velocity).data.x[bullet] = 50
```

`angular` turns the node clockwise, in radians per second. The speed is in the world, whatever the node is attached to. The node also moves with its parent.

## Make it solid

Add a `Collider` for the shape, and a `Body`:

```ts
import { Collider } from '@ineka/collision'
import { Body } from '@ineka/physics'

const crate = createNode(engine, [
  Transform({ x: 100, y: 0 }),
  Collider({ width: 40, height: 40 }),
  Body({ mass: 2 }),
])
```

A `Body` adds a `Velocity` when there is none. Walls and floors do not need a `Body`: a `Collider` is enough to stop the others.

### Pick a type of body

<Example name="physics-types" keys="Three planks and six crates" code="false" />

| Type | |
| --- | --- |
| `dynamic` | Falls, gets pushed and bounces. This is the default, and the type of the crates |
| `kinematic` | Follows its `Velocity`, and pushes without being pushed: a lift |
| `static` | Does not move. Use it for a wall with its own `bounce` or `friction` |

The lift of this game is one line in a `fixed-step` system:

```ts
engine.get(Velocity).data.y[lift] = -Math.sin(time * 2) * 120
```

::: warning Drive a lift with its speed
If you write the position of a lift, or move it with a [tween](./tween), the physics sees a speed of 0. The crates on it stay behind when it moves to the side. Change its `Velocity`.
:::

### Let something fall without blocking the player

A coin with a `Body` lands on the floor, and also stops a player who walks into it. Put the coins in a [layer](./collision#choose-what-touches-what) of their own that only meets the floor, then look for them around the player:

```ts
const COIN = 1 << 2

createNode(engine, [
  Coin(),
  Transform({ x: 140, y: 20 }),
  Collider({ radius: 9, layer: COIN, mask: 1 }), // The floor is in layer 1.
  Body({ bounce: 0.3 }),
])

// In a system. The player is a box of 24 by 34, in a layer other than 1.
const { x, y } = engine.get(Transform).data
for (const coin of queryArea(engine, { x: x[player], y: y[player], width: 24, height: 34 }, { mask: COIN }))
  destroyNode(engine, coin)
```

## Tune how it feels

<Example name="physics-bounce" region="again" keys="Space drops the balls again" touch="Space" />

| Field | Default | |
| --- | --- | --- |
| `bounce` | `0` | How much speed it keeps after a hit, from 0 to 1. The highest of the two nodes counts |
| `friction` | `0.4` | From 0 (ice) to 1 and more. If one of the two nodes has 0, they slide |
| `mass` | `1` | More than 0. It only matters between bodies, and when you push one |
| `gravityScale` | `1` | How much gravity it feels. 0 floats, and -1 falls up |
| `damping` | `0` | How fast it slows down by itself. With 1, about a third of the speed is left after a second |
| `lockRotation` | `false` | Keeps the body from turning |

A ball for [Breakout](./tutorial) keeps all of its speed with `Body({ bounce: 1, friction: 0 })` and a gravity of 0.

### Teleport a body

Write the new place in `Transform`, then call `engine.snap`, as the code above does. Without it, the engine draws the way between the two places for one step. Set the speed to 0 as well, or the body arrives with the one it had.

## Push a body

```ts
import { applyForce, applyImpulse } from '@ineka/physics'

// Once: a jump, a hit.
applyImpulse(engine, crate, 0, -400)

// At each fixed step, for as long as it lasts: an engine, the wind.
applyForce(engine, ship, 0, -500)
```

| You want | Use |
| --- | --- |
| A hit, an explosion, a recoil | `applyImpulse` |
| A rocket, the wind, a magnet | `applyForce`, at each fixed step |
| An exact speed, whatever the mass | Write in `Velocity` |

A heavy body changes less. Both functions take a point in the world as well, `applyImpulse(engine, crate, 200, 0, x, y)`, to push a side of the body and make it turn. They only push `dynamic` bodies.

## Run your systems at the right time

All of this happens in `fixed-step`, in this order:

| System | Good for |
| --- | --- |
| Yours, with `before: 'collision'` | Reading the keys, changing speeds, applying forces |
| `collision` | Finds what touches |
| `physics` | Solves the contacts, then moves the nodes |
| Yours, with `after: 'physics'` | Reacting to contacts: score, sounds, destroying nodes |

```ts
engine.addSystem('fixed-step', () => {
  forEachContactStarted(engine, Ball, Brick, (ball, brick) => {
    destroyNode(engine, brick)
  })
}, { name: 'break-bricks', after: 'physics' })
```

::: warning The ball goes through the brick it breaks
Your system destroys the brick between `collision` and `physics`, so the ball has nothing left to bounce on. Add `after: 'physics'`.
:::

## Physics or `moveAndSlide`?

| You want | Use |
| --- | --- |
| Crates, balls, debris, a pinball | A `Body` |
| A player that stops and turns at once | [`moveAndSlide`](./collision#move-a-character), see [Move a player](./movement) |
| A bullet or a cloud | `Velocity` alone |

## Know the limits

- A `dynamic` body stops where it first hits something and bounces at the next step. Thin walls stop it at any speed. Three things can still pass through: a body that turns fast, a sensor, and a `kinematic` node that moves more than its size in one step.
- Stacks of about ten boxes stand still. Much higher ones can fall by themselves.
- Each body has one `Collider`. A shape on a child node blocks the others, but does not push its parent.
- Shapes are boxes and circles. There are no joints, polygons or soft bodies.

To see where nodes go, turn on the `Velocities` layer in the [editor](./editor).
