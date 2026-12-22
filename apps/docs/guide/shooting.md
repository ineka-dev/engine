---
description: A gun with a cooldown, a spawner, hits, enemies that chase, and bullets that move fast
---

# Shooting and enemies

A gun that repeats, enemies that arrive one after the other, and a rule for the hits.

<Example name="shooting" region="gun" keys="Up and down move, hold Space to shoot" try="set cooldown to 0.05" touch="ArrowUp ArrowDown Space" />

## Shoot

The gun is a trait with a timer. `cooldown` is the time between two shots, in seconds. You can give a `Gun` to any node: replace the test on the Space key with a field such as `isShooting`, and a turret can use it too.

A bullet is a node with a [`Velocity`](./physics) that moves it. Its collider is a **sensor**: it reports what it touches and pushes nothing.

To aim at the pointer, turn the speed:

```ts
const { x, y } = getPointer(engine)!.world
const angle = Math.atan2(y - gunY, x - gunX)

createNode(engine, [
  Bullet(),
  Transform({ x: gunX, y: gunY, rotation: angle }),
  Velocity({ x: Math.cos(angle) * 640, y: Math.sin(angle) * 640 }),
  // The Shape and the Collider, as above.
])
```

::: details Get the exact fire rate
A cooldown of 0.15 s should give 67 shots in 10 seconds. This gun gives 60. A shot can only leave on a step, and `timer[id] = cooldown[id]` forgets the time that was left over:

| `cooldown` | Shots in 10 s | Expected |
| --- | --- | --- |
| 0.25 | 38 | 40 |
| 0.15 | 60 | 67 |
| 0.1 | 86 | 100 |
| 0.05 | 150 | 200 |

If the damage per second matters in your game, keep the remainder:

```ts
timer[id] = Math.max(-delta, timer[id]) + cooldown[id]
```

The average is then right. `Math.max` prevents a burst of shots after a long rest.
:::

## Bring in enemies

A spawner is also a trait with a timer. It sits on a node of its own, which draws nothing:

<Example name="shooting" region="spawner" game="false" />

Add a second spawner to get twice as many enemies. To make the game harder with time, shorten `every` at each enemy:

```ts
every[id] = Math.max(0.2, every[id] * 0.98)
```

## Hit

<Example name="shooting" region="rules" game="false" />

Run `rulesSystem` after `physics`, so that it reads the contacts of the same step.

`cleanSystem` removes what leaves the view. Without it, each missed bullet flies forever, and the game slows down after a few minutes.

For enemies that take several hits, see [Health and damage](./health).

::: details How fast can a bullet go?
The engine tests contacts at the end of each step, and does not look at the way in between. A bullet is safe while it moves less, in one step, than the width of both shapes together. Here, 14 + 28 = 42 pixels per step, or 2,520 pixels per second. Count the speed of the enemy too, if it comes from the front.

Above that, cast a ray along the way before the bullet moves:

```ts
const lookAheadSystem = defineSystem(
  [Bullet, Transform, Velocity],
  (engine, delta, id, bullet, transform, velocity) => {
    const x = transform.data.x[id]
    const y = transform.data.y[id]
    const toX = x + velocity.data.x[id] * delta
    const toY = y + velocity.data.y[id] * delta
    const hit = raycast(engine, x, y, toX, toY, { ignore: id, includeSensors: true })
    if (hit && engine.has(hit.node, Enemy)) {
      destroyNode(engine, id)
      destroyNode(engine, hit.node)
    }
  },
)

engine.addSystem('fixed-step', lookAheadSystem, { name: 'look-ahead', before: 'physics' })
```

Rays skip sensors by default, and the enemies are sensors: this is why `includeSensors` is there. You need none of this for a bullet with a `Body` and solid enemies. [The solver](https://github.com/ineka-dev/engine/blob/main/packages/physics/src/Solver.ts) already looks along the way of each body.
:::

## Enemies that chase

Take the direction of the player, and make its length 1:

```ts
const chaseSystem = defineSystem(
  [Enemy, Transform, Velocity],
  (engine, delta, id, enemy, transform, velocity) => {
    const player = engine.query(Player).activeNodes[0]
    const { x, y } = transform.data
    const distance = Math.hypot(x[player] - x[id], y[player] - y[id]) || 1
    velocity.data.x[id] = (x[player] - x[id]) / distance * 80
    velocity.data.y[id] = (y[player] - y[id]) / distance * 80
  },
)
```

If each enemy has its own target, store a [reference](./advanced-traits#references-to-nodes) in its trait.
