# Physics

`@ineka/physics` moves nodes, and makes them fall, collide and bounce. It needs [`@ineka/collision`](./collision).

```ts
import { collisionPlugin } from '@ineka/collision'
import { physicsPlugin } from '@ineka/physics'

engine.use(collisionPlugin())
engine.use(physicsPlugin({ gravity: 1000 }))
```

Gravity is in pixels per second squared. Use `gravity: 0` for a game seen from above, or `{ x, y }` for another direction. You can change it at any time with `engine.context.physics.gravity.y = 500`.

---

## 1. Move a Node

`Velocity` is a speed in pixels per second. A node that only has this moves in a straight line, through everything:

```ts
import { createNode, Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'

const bullet = createNode(engine, [Transform({ x: 100 }), Velocity({ x: 0, y: -600 })])

engine.get(Velocity).data.x[bullet] = 50
```

`angular` turns the node, in radians per second. The speed is in the world, whatever the node is attached to. A node also moves with its parent.

---

## 2. Make It Solid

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

| Type | |
| --- | --- |
| `dynamic` | Falls, is pushed, and bounces. This is the default |
| `kinematic` | Follows its `Velocity`, and pushes without being pushed: a lift |
| `static` | Never moves. Use it for a wall with its own `bounce` or `friction` |

| Field | Default | |
| --- | --- | --- |
| `mass` | `1` | More than 0. Only matters between bodies |
| `bounce` | `0` | How much speed it keeps after a hit, from 0 to 1. The highest of the two nodes counts |
| `friction` | `0.4` | From 0 (ice) to 1 and more. With 0 on one side, there is none |
| `gravityScale` | `1` | How much gravity it feels |
| `damping` | `0` | How fast it slows down by itself |
| `lockRotation` | `false` | Never turns: for characters |

---

## 3. Example: Breakout

The ball keeps all of its speed, and nothing slows it down:

```ts
engine.use(collisionPlugin())
engine.use(physicsPlugin({ gravity: 0 }))

createNode(engine, [
  Transform({ x: 400, y: 500 }),
  Collider({ radius: 8 }),
  Velocity({ x: 300, y: -300 }),
  Body({ bounce: 1, friction: 0 }),
  Ball(),
])

createNode(engine, [Transform({ x: 400, y: 60 }), Collider({ width: 60, height: 20 }), Brick()])

engine.addSystem('fixed-step', () => {
  forEachContactStarted(engine, Ball, Brick, (ball, brick) => {
    destroyNode(engine, brick)
  })
}, { name: 'break-bricks', after: 'physics' })
```

---

## 4. Push

```ts
import { applyForce, applyImpulse } from '@ineka/physics'

// Once: a jump, a hit.
applyImpulse(engine, player, 0, -400)

// At each fixed step, for as long as it lasts: an engine, the wind.
applyForce(engine, ship, 0, -500)
```

A heavy body changes less. Both take a point in the world as well, to push a side of the body and make it turn. They only push `dynamic` bodies.

You can also write in `Velocity`: that sets the speed, whatever the mass.

---

## 5. Order Your Systems

All of this runs in `fixed-step`, in this order:

| Your system | Good for |
| --- | --- |
| `before: 'collision'` | Reading the keys, changing speeds, applying forces |
| `collision` | Finds what touches |
| `physics` | Solves the contacts, then moves the nodes |
| `after: 'physics'` | Reacting to contacts: score, sounds, destroying nodes |

**Rule of Thumb:** Destroy nodes after `physics`. Between `collision` and `physics`, the brick is gone before the ball has bounced on it.

---

## Good to Know

- A `dynamic` body stops where it first hits something and bounces at the next step. It does not go through walls, even thin ones, at any speed. This does not count turning, sensors, and `kinematic` nodes that move more than their size in one step.
- To teleport a body, write in `Transform`, then call `engine.snap(node)`.
- To draw where nodes go, turn on the `Velocities` layer in the [editor](./editor).
- Stacks of about ten boxes stand still. Much higher ones can fall by themselves.
- One `Collider` per body: a shape on a child node blocks the others, but does not push its parent.
- Joints, polygons, soft bodies and 3D are out of scope.
