---
description: A gun that repeats, waves of enemies, and what happens on a hit
---

# Shooting and enemies

A gun that repeats, enemies that keep coming, and a rule that removes both.

<Example name="shooting" keys="Up and down move, hold Space to shoot" touch="ArrowUp ArrowDown Space" code="false" />

## Shoot

The gun is a trait with a timer. While the timer runs, you cannot shoot again:

<Example name="shooting" region="gun" game="false" />

`Gun` knows nothing about the player. Give it to an ally or to a turret and it shoots too, once you replace the test on the Space key with something else, such as an `isShooting` field.

A bullet is a node like the others. You don't need to recycle bullets in a pool: creating a node reuses the memory of a destroyed one.

To aim at the pointer, turn the speed:

```ts
const { x, y } = getPointer(engine)!.world
const angle = Math.atan2(y - gunY, x - gunX)

createNode(engine, [
  Bullet(),
  Transform({ x: gunX, y: gunY, rotation: angle }),
  Velocity({ x: Math.cos(angle) * 640, y: Math.sin(angle) * 640 }),
  // …
])
```

## Bring in enemies

A spawner is also a trait with a timer, on a node that you cannot see:

<Example name="shooting" region="spawner" game="false" />

Two spawners give twice as many enemies. To make the game harder with time, lower `every` at each spawn: `every[id] = Math.max(0.2, every[id] * 0.98)`.

## Hit

<Example name="shooting" region="rules" game="false" />

Run the rules after `physics`, and use sensors for the bullets: they don't have to push what they hit.

Remove what leaves the screen. Without the second system, each missed bullet flies forever, and your game slows down after a few minutes. In the [editor](./editor), look at the number of nodes: it should stay stable.

::: warning Fast bullets go through thin things
A bullet at 3,000 pixels per second moves 50 pixels between two steps, and can jump over an enemy. Use a [`raycast`](./collision) between its last position and the new one, or let the shot hit at once with a single ray.
:::

## Enemies that chase

Take the direction of the player, and make its length 1:

```ts
const chaseSystem = defineSystem([Enemy, Transform, Velocity], (engine, delta, id, enemy, transform, velocity) => {
  const player = engine.query(Player).activeNodes[0]
  const { x, y } = transform.data
  const distance = Math.hypot(x[player] - x[id], y[player] - y[id]) || 1
  velocity.data.x[id] = (x[player] - x[id]) / distance * 80
  velocity.data.y[id] = (y[player] - y[id]) / distance * 80
})
```

For an enemy that chases one target among several, store a [reference](./advanced-traits#references-to-nodes) in its trait.

One hit for each enemy is a start. Give them [health](./health) next.
