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

Gravity is in pixels per second squared, and 1000 is the default. In a game in meters, with `collisionPlugin({ unitsPerMeter: 1 })`, the default is 10. Use `gravity: 0` for a game seen from above, or `{ x, y }` for another direction. You can change it during the game with `engine.context.physics.gravity.y = 500`.

## Move a node in a straight line

`Velocity` is a speed in pixels per second. A node that only has this goes through everything, and gravity does not pull it. Use it for a bullet or a cloud:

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

A `Body` adds a `Velocity` when there is none. Walls and floors do not need a `Body`: a `Collider` is enough to stop the others.

A body has one of three types:

| Type | |
| --- | --- |
| `dynamic` | Falls, gets pushed and bounces. This is the default |
| `kinematic` | Follows its `Velocity`, and pushes without being pushed: a lift |
| `static` | Does not move. Use it for a wall with its own `bounce` or `friction` |

::: warning The crates stay behind when the lift moves
You write the position of the lift, or move it with a [tween](./tween). The physics then sees a speed of 0, and does not carry what is on it. Change its `Velocity`.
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
| `mass` | `1` | More than 0. It only matters between bodies, and when you push one |
| `gravityScale` | `1` | How much gravity it feels. 0 floats, and -1 falls up |
| `damping` | `0` | How fast it slows down by itself. With 1, about a third of the speed is left after a second |
| `lockRotation` | `false` | Keeps the body from turning |

The ball of [Breakout](./tutorial) keeps all of its speed with `Body({ bounce: 1, friction: 0 })` and a gravity of 0.

### Teleport a body

```ts
engine.get(Transform).data.y[ball] = 50
engine.get(Velocity).data.y[ball] = 0
engine.snap(ball)
```

Without `engine.snap`, the engine draws the way between the two places for one step.

## Push a body

```ts
import { applyForce, applyImpulse } from '@ineka/physics'

// Once: a jump, a hit, an explosion.
applyImpulse(engine, crate, 0, -400)

// At each fixed step, for as long as it lasts: an engine, the wind.
applyForce(engine, ship, 0, -500)
```

A heavy body changes less: with a mass of 2, a push of 400 adds 200 pixels per second. For an exact speed, whatever the mass, write in `Velocity`.

Both functions take a point in the world as well, `applyImpulse(engine, crate, 200, 0, x, y)`, to push a side of the body and make it turn. They only push `dynamic` bodies.

## Run your systems at the right time

All of this happens in `fixed-step`, in this order:

| System | Good for |
| --- | --- |
| Yours, with `before: 'collision'` | Reading the keys, changing speeds, applying forces |
| `collision` | Finds what touches |
| `physics` | Solves the contacts, then moves the nodes |
| Yours, with `after: 'physics'` | Reacting to contacts: score, sounds, destroying nodes |

::: warning The ball goes through the brick it breaks
Your system destroys the brick between `collision` and `physics`, so the ball has nothing left to bounce on. Add `after: 'physics'`.
:::

::: details How one step is solved, and what it costs
`collision` finds the contacts once per step. `physics` then cuts the step into 4 smaller ones. In each of them:

1. gravity changes the speeds;
2. the solver applies the impulses of the last step again, which are nearly right for what is at rest;
3. 2 passes over all the contacts correct the speeds, and push apart what is too deep;
4. the solver adds up how far each body has moved;
5. 2 more passes run without the push, so that it does not leave any speed behind.

A pass looks at one contact at a time, and each correction disturbs the neighbors. These are sequential impulses with small steps and soft contacts, the same family as Box2D 3. Two things that Box2D has are missing here: solving on several threads, and sleep for the bodies at rest.

The solver takes the contacts in the order in which they began. The same inputs give the same result on the same machine, which makes replays and tests possible.

| Crates in piles of 5 | One step (Node.js, Ryzen 7 7800X3D) |
| --- | --- |
| 100 | 0.2 ms |
| 1000 | 2.2 ms |

A pile at rest costs as much as a pile that falls. When crates have landed for good, remove their `Body` and their `Velocity`: they become walls, which cost almost nothing. The source is in [`Solver.ts`](https://github.com/ineka-dev/engine/blob/main/packages/physics/src/Solver.ts).
:::

## Physics or `moveAndSlide`?

| You want | Use |
| --- | --- |
| Crates, balls, debris, a pinball | A `Body` |
| A player that stops and turns at once | [`moveAndSlide`](./collision#move-a-character), see [Move a player](./movement) |
| A bullet or a cloud | `Velocity` alone |

## Know the limits

- Thin walls stop a `dynamic` body at any speed. Three things can still pass through: a body that turns fast, a sensor, and a `kinematic` node that moves more than its size in one step.
- Stacks of about ten boxes stand still. In our tests, a stack of 15 stood for 30 seconds and a stack of 20 fell.
- Each body has one `Collider`. A shape on a child node blocks the others, but does not push its parent.
- Bodies are boxes and circles. They can hit an [outline](./collision#follow-a-rock-or-a-cave), such as a cave. There are no joints or soft bodies.

To see where nodes go, turn on the `Velocities` layer in the [editor](./editor).

::: details Why a fast ball does not cross a thin wall
At 100,000 pixels per second, a ball moves 1667 pixels per step. The contacts of this step know nothing about a wall that is 1000 pixels away.

Before it moves the ball, the engine sweeps its shape along the way and computes the time of the first hit. The ball stops there and waits for the end of the step. The next step finds a contact, and the ball bounces with the speed that it had. It loses less than 1/60 second.

The sweep uses the movement of one node seen from the other, so two bodies that cross each other also meet. It only follows straight movement: a long plank that spins can put its end through a wall, and the solver pushes it out after.

A bullet that has a `Velocity` and a sensor moves without any of this. If it can jump over its target in one step, give it a `Body`, or a `raycast` between its two positions.
:::
