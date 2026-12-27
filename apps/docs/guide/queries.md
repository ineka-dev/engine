---
description: Your own loops, finding one node, creating and destroying in a loop, the order of systems and phases
---

# Queries and systems

A query is the list of the nodes that have some traits. `defineSystem` goes through this list for you. Use the list yourself to compare nodes, to find one, or to stop early.

<Example name="crowd" region="spread" keys="Arrows move the blue circle" try="change / 2 to / 40, and the enemies pile up" touch="ArrowLeft ArrowRight ArrowUp ArrowDown" />

This system compares each enemy with the others, so it is a plain function with two loops.

## Write your own loop

```ts
import type { Engine } from '@ineka/engine'
import { Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'

export function movementSystem(engine: Engine, delta: number): void {
  const moving = engine.query(Transform, Velocity)
  const [transform, velocity] = moving.traits
  for (let i = 0; i < moving.activeNodeCount; i++) {
    const id = moving.activeNodes[i]
    transform.data.x[id] += velocity.data.x[id] * delta
    transform.data.y[id] += velocity.data.y[id] * delta
  }
}
```

| Property | |
| --- | --- |
| `activeNodeCount` | How many nodes match |
| `activeNodes` | Their numbers, from index `0` to `activeNodeCount - 1` |
| `traits` | The data of the traits, in the order you asked for them |
| `matches(id)` | Whether a node has these traits now |

You can call `engine.query` in each frame: the engine builds the list once and keeps it up to date.

::: warning Stop at activeNodeCount
Old numbers stay after the end of the list, so do not use `for…of`. The order changes when a node leaves.
:::

::: details How many nodes can you compare with each other?
Two loops make `n × (n - 1) / 2` comparisons. Measured on a Ryzen 7 7800X3D, for each step:

| Nodes | With `Math.hypot` | With squares |
| --- | --- | --- |
| 100 | 0.15 ms | 0.03 ms |
| 300 | 1.4 ms | 0.15 ms |
| 1,000 | 20 ms | 1.5 ms |

Compare the squares, and take the root of the few pairs that are close:

```ts
const [awayX, awayY] = [x[b] - x[a], y[b] - y[a]]
const square = awayX * awayX + awayY * awayY
if (square === 0 || square >= SIZE * SIZE)
  continue
const distance = Math.sqrt(square)
```

Past a few hundred nodes, give them a `Collider` and read their [contacts](./collision).
:::

## Find one node

For the player or the ball, take the first node of a query:

```ts
const players = engine.query(Transform, Player)
if (players.activeNodeCount === 0)
  return
const player = players.activeNodes[0]
```

Keep the check. In an empty query, `activeNodes[0]` still holds a number.

## Read several queries

This system turns each cannon to the closest enemy:

```ts
function aimSystem(engine: Engine): void {
  const cannons = engine.query(Transform, Cannon)
  const enemies = engine.query(Transform, Enemy)
  const { x, y, rotation } = engine.get(Transform).data
  const hidden = engine.get(Hidden)

  for (let i = 0; i < cannons.activeNodeCount; i++) {
    const cannon = cannons.activeNodes[i]
    let [closest, shortest] = [NO_NODE, 200]
    for (let j = 0; j < enemies.activeNodeCount; j++) {
      const enemy = enemies.activeNodes[j]
      const distance = Math.hypot(x[enemy] - x[cannon], y[enemy] - y[cannon])
      if (distance < shortest && !hidden.hasNode(enemy))
        [closest, shortest] = [enemy, distance]
    }
    if (closest !== NO_NODE)
      rotation[cannon] = Math.atan2(y[closest] - y[cannon], x[closest] - x[cannon])
  }
}
```

A query cannot ask for "without a trait". Check it in the loop with `hasNode`, as above.

## Create and destroy in a loop

Here, each rocket replaces itself with 30 sparks:

```ts
const rocketSystem = defineSystem([Rocket, Transform], (engine, delta, id, rocket) => {
  rocket.data.fuse[id] -= delta
  if (rocket.data.fuse[id] > 0)
    return
  const { x, y } = engine.get(Transform).data
  const place = { x: x[id], y: y[id] }
  destroyNode(engine, id)
  for (let i = 0; i < 30; i++)
    createNode(engine, [Spark(), Transform(place)])
})
```

Data changes at once. Queries change when the system ends, so the list stays the same during your loop. `defineSystem` skips the nodes that you destroyed on the way. In your own loop, ask `matches`:

```ts
for (let i = 0; i < bombs.activeNodeCount; i++) {
  const bomb = bombs.activeNodes[i]
  if (bombs.matches(bomb))
    explode(engine, bomb) // It can destroy other bombs.
}
```

To count the balls that are left right after you destroy one, use `engine.get(Ball).activeNodeCount`: the count of the trait changes at once.

In an event listener or a timer, queries change at each line. Put your loop in `engine.batch(() => { … })` to get the same protection.

::: warning A loop that creates thousands of nodes
Past `initialCapacity`, 10,000 nodes by default, the engine replaces its arrays with bigger ones. Read `transform.data` again after you create nodes.
:::

## Decide which system runs first

Systems of one phase run in the order you add them. Name them, and place them with `before` and `after`:

```ts
engine.addSystem('fixed-step', followSystem, { name: 'follow', after: 'movement' })
engine.addSystem('fixed-step', scoreSystem, { name: 'score', after: ['movement', 'collision'] })
```

You will need `before: 'collision'` and `after: 'physics'` the most, see [Physics](./physics). The console warns you when a name looks like a typo. `engine.systems` lists the systems in the order they run.

`before` and `after` work inside one [phase](./concepts#pick-a-phase). A frame can run `fixed-step` zero, one or several times. `engine.pause()` stops `fixed-step` and `step`, and the other phases go on.

## Turn a system off

```ts
const gravity = engine.addSystem('fixed-step', gravitySystem, { name: 'gravity' })

gravity.enabled = false // Skip it for now.
engine.removeSystem(gravity)
```

If a system throws, the engine reports the error once and the game goes on.

## Teleport without a slide

The engine draws a node between its last two positions. Call `engine.snap` when you send it to another place, or the player sees it slide there:

```ts
transform.data.x[player] = checkpoint.x
transform.data.y[player] = checkpoint.y
engine.snap(player)
```
