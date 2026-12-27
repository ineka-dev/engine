---
description: Speed, gravity, bounces, pushes, when to use moveAndSlide in its place, and how the solver works
---

# Physics

`@ineka/physics` gives nodes a speed, and makes them fall, push each other and bounce.

<Example name="physics" region="pile" keys="Click to push the balls" try="set BOUNCE to 1" />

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

Gravity is in pixels per second squared. The default is 1000, or 10 in a game in meters. Use `0` for a game seen from above, or `{ x, y }` for another direction. To change it during the game, write to `engine.context.physics.gravity`.

## Move a node in a straight line

`Velocity` is a speed in pixels per second. Alone, it moves a bullet or a cloud through everything, without gravity:

```ts
import { Velocity } from '@ineka/physics'

const bullet = createNode(engine, [Transform({ x: 100 }), Velocity({ x: 0, y: -600 })])

engine.get(Velocity).data.x[bullet] = 50
```

`angular` turns the node clockwise, in radians per second.

## Make it solid

Add a `Collider` for the shape, and a `Body` to make it fall and bounce:

```ts
import { Collider } from '@ineka/collision'
import { Body } from '@ineka/physics'

const crate = createNode(engine, [
  Transform({ x: 100, y: 0 }),
  Collider({ width: 40, height: 40 }),
  Body({ mass: 2 }),
])
```

A `Body` adds a `Velocity` when there is none. For a wall or a floor, a `Collider` is enough.

| Type of `Body` | |
| --- | --- |
| `dynamic` | Falls, gets pushed and bounces. This is the default |
| `kinematic` | Follows its `Velocity`, and pushes without being pushed: a lift |
| `static` | Does not move. Use it for a wall with its own `bounce` or `friction` |

::: warning The crates stay behind when the lift moves
Move the lift with its `Velocity`. If you write its position or use a [tween](./tween), the physics sees a speed of 0.
:::

### Let something fall without blocking the player

Put the coins in a [layer](./collision#choose-what-touches-what) that only meets the floor, then look for them around the player:

```ts
const COIN = 1 << 2

createNode(engine, [
  Coin(),
  Transform({ x: 140, y: 20 }),
  Collider({ radius: 9, layer: COIN, mask: 1 }), // The floor is in layer 1.
  Body({ bounce: 0.3 }),
])

// In a system. The player is in a layer other than 1.
const area = { x: x[player], y: y[player], width: 24, height: 34 }
for (const coin of queryArea(engine, area, { mask: COIN }))
  destroyNode(engine, coin)
```

## Tune how it feels

| Field of `Body` | Default | |
| --- | --- | --- |
| `bounce` | `0` | How much speed it keeps after a hit, from 0 to 1. The highest of the two nodes counts |
| `friction` | `0.4` | From 0 (ice) to 1 and more. If one of the two nodes has 0, they slide |
| `mass` | `1` | Matters between bodies, and when you push one |
| `gravityScale` | `1` | How much gravity it feels. 0 floats, and -1 falls up |
| `damping` | `0` | How fast it slows down. With 1, about a third of the speed is left after a second |
| `lockRotation` | `false` | Keeps the body from turning |

To teleport a body, write its position and its speed, then call `engine.snap`:

```ts
engine.get(Transform).data.y[ball] = 50
engine.get(Velocity).data.y[ball] = 0
engine.snap(ball)
```

## Push a body

```ts
import { applyForce, applyImpulse } from '@ineka/physics'

// Once: a jump, a hit, an explosion.
applyImpulse(engine, crate, 0, -400)

// At each fixed step, for as long as it lasts: an engine, the wind.
applyForce(engine, ship, 0, -500)
```

With a mass of 2, a push of 400 adds 200 pixels per second. For an exact speed, write in `Velocity`.

Add a point in the world to push a side of the body and make it turn: `applyImpulse(engine, crate, 200, 0, x, y)`. Both functions push `dynamic` bodies.

## Run your systems at the right time

| System, in `fixed-step` | Good for |
| --- | --- |
| Yours, with `before: 'collision'` | Reading the keys, changing speeds, applying forces |
| `collision` | Finds what touches |
| `physics` | Solves the contacts, then moves the nodes |
| Yours, with `after: 'physics'` | Reacting to contacts: score, sounds, destroying nodes |

::: warning The ball goes through the brick it breaks
Your system destroys the brick before `physics` can bounce the ball. Add `after: 'physics'`.
:::

::: details How is one step solved, and what does it cost?
`physics` cuts the step into 4 smaller ones. In each of them, it applies gravity and the impulses of the last step, corrects the speeds of the contacts in 2 passes, then runs 2 more passes so that pushing bodies apart leaves no speed behind. This is the same family as Box2D 3: sequential impulses with small steps and soft contacts. Ineka has no threads, and no sleep for bodies at rest.

The same inputs give the same result on the same machine.

| Crates in piles of 5 | One step (Ryzen 7 7800X3D) |
| --- | --- |
| 100 | 0.2 ms |
| 1,000 | 2.2 ms |

A pile at rest costs as much as one that falls. When crates have landed for good, remove their `Body` and `Velocity`: they become walls.
:::

## Physics or `moveAndSlide`?

| You want | Use |
| --- | --- |
| Crates, balls, debris, a pinball | A `Body` |
| A player that stops and turns at once | [`moveAndSlide`](./collision#move-a-character), see [Move a player](./movement) |
| A bullet or a cloud | `Velocity` alone |

## Know the limits

- A thin wall stops a `dynamic` body at any speed. Three things can pass through: a body that spins fast, a sensor, and a `kinematic` node that moves more than its size in one step.
- Stacks of about ten boxes stand still. In our tests, a stack of 15 stood for 30 seconds and a stack of 20 fell.
- Each body has one `Collider`. A shape on a child node blocks the others, but does not push its parent.
- Bodies are boxes and circles. They can hit an [outline](./collision#follow-a-rock-or-a-cave). You have no joints or soft bodies.

To see where nodes go, turn on the `Velocities` layer in the [editor](./editor).
