---
description: Your own loops, finding one node, creating and destroying in a loop, the order of systems and phases
---

# Queries and systems

A query is the list of the nodes that have some traits: all the enemies, or everything that has a speed. `defineSystem` goes through this list for you, see [Nodes, traits and systems](./concepts). Use the list yourself to compare nodes with each other, to find one of them, or to stop before the end.

<Example name="crowd" region="spread" keys="The arrows move the white circle" try="change / 2 to / 40, and the enemies pile up" touch="ArrowLeft ArrowRight ArrowUp ArrowDown" />

All the enemies walk to the player. This system keeps them apart: it compares each enemy with each other one. `defineSystem` gives you one node at a time, so the system is a plain function with two loops.

## Write your own loop

`engine.query` takes traits and returns a `Query`. This loop moves each node that has a position and a speed:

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
| `matches(id)` | Whether a node has all these traits at this moment |

You can call `engine.query` in each frame. The engine builds the list once, then updates it when a node gains or loses one of the traits.

::: warning Stop at activeNodeCount
`activeNodes` has room for all the nodes of the engine, and old numbers stay after the end of the list. Do not use `for…of`. The order also changes when a node leaves, so do not rely on it.
:::

::: details How many nodes can you compare with each other?
The two loops of the example make `n × (n - 1) / 2` comparisons: 4,005 for its 90 enemies, and 499,500 for 1,000. Measured on a Ryzen 7 7800X3D, for each step:

| Nodes | With `Math.hypot` | With squares |
| --- | --- | --- |
| 100 | 0.15 ms | 0.03 ms |
| 300 | 1.4 ms | 0.15 ms |
| 1,000 | 20 ms | 1.5 ms |

`Math.hypot` guards against overflow, and this care is slow. Compare the squares, and take the root of the few pairs that are close:

```ts
const [awayX, awayY] = [x[b] - x[a], y[b] - y[a]]
const square = awayX * awayX + awayY * awayY
if (square === 0 || square >= SIZE * SIZE)
  continue
const distance = Math.sqrt(square)
```

Past a few hundred nodes, give them a `Collider` and read their contacts. [`@ineka/collision`](./collision) keeps shapes in a grid and compares each one with its neighbours.
:::

## Find one node

For the player, the ball or the camera, take the first node of a query:

```ts
const players = engine.query(Transform, Player)
if (players.activeNodeCount === 0)
  return
const player = players.activeNodes[0]
```

Keep the check if the player can die. In an empty query, `activeNodes[0]` still holds a number: the last player, or `0`, which is the root node.

## Read several queries

A system can use as many queries as it needs. This one turns each cannon to the closest enemy:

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

`engine.get(Transform)` gives the data of a trait for all nodes, whichever query they come from. `NO_NODE` is `-1`, a number that no node has.

There is no query for "without a trait". Check it in the loop with `hasNode`, as above.

## Create and destroy in a loop

You can create and destroy nodes in the middle of a loop. Here, each rocket replaces itself with 30 sparks:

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

Queries do not change while a system runs. The engine updates them when it ends, and the sparks then join their queries.

The data changes at once. If an earlier turn of the loop has destroyed a node, `defineSystem` skips it for you. In your own loop, ask `matches`:

```ts
for (let i = 0; i < bombs.activeNodeCount; i++) {
  const bomb = bombs.activeNodes[i]
  if (bombs.matches(bomb))
    explode(engine, bomb) // It can destroy other bombs.
}
```

After you destroy the last ball, `activeNodeCount` of the query is still 1 until the system ends. `engine.get(Ball).activeNodeCount`, the count of the trait, changes at once.

In an event listener or a timer, there is no system to wait for: queries change at each `createNode` and `destroyNode`. Put your loop in `engine.batch(() => { … })` to get the same protection.

::: details What happens at the end of a system
The engine keeps the numbers of the nodes that have gained or lost a trait. When the system returns, it compares each of them with each query, which takes one operation on bits. It then adds the node to the list, or puts the last node of the list in its place.

The numbers of destroyed nodes come back into use at the same moment. Inside one system, node 12 is the same node from the first line to the last.

| Where you change a node | The data | The queries |
| --- | --- | --- |
| In a system | At once | At the end of the system |
| In `engine.batch` | At once | At the end of the outermost batch |
| Elsewhere | At once | At once |

When the game goes past `initialCapacity`, 10,000 nodes by default, the engine replaces all its arrays with bigger ones. A `const { x } = transform.data` from before then points to an old array. In a loop that creates many nodes, read `transform.data` again after you create some.

The code is in [`Engine`](https://github.com/ineka-dev/engine/blob/main/packages/engine/src/core/Engine.ts) and [`Query`](https://github.com/ineka-dev/engine/blob/main/packages/engine/src/core/Query.ts).
:::

## Decide which system runs first

Systems of one phase run in the order you add them. The order matters when one reads what another writes: a label that follows a ship before the ship has moved is always one step late.

Name your systems, and place them with `before` and `after`. Each takes a name or a list of names:

```ts
engine.addSystem('fixed-step', followSystem, { name: 'follow', after: 'movement' })
engine.addSystem('fixed-step', scoreSystem, { name: 'score', after: ['movement', 'collision'] })
```

The packages name their systems too. You will need `before: 'collision'` and `after: 'physics'` the most, see [Physics](./physics).

You can name a system that does not exist, so that a plugin works with or without another one. The console warns you when it looks like a mistake:

```text
System wind runs before "movment", which does not exist: did you mean "movement"?
System glow cannot run after movement: it is in the step phase, and movement in the fixed-step phase
```

If `a` waits for `b` and `b` waits for `a`, `addSystem` throws. `engine.systems` lists the systems in the order they run.

### Phases

`before` and `after` work inside one phase. The phases have an order of their own: `input`, `fixed-step`, `step`, `transform`, `render`. [Pick a phase](./concepts#pick-a-phase) tells what goes where.

- A frame can run `fixed-step` zero, one or several times, to keep 60 steps per second on any screen.
- `engine.pause()` stops `fixed-step` and `step`. The other phases go on, so a paused game still draws and reads the keys.

## Turn a system off

`addSystem` returns the system. Keep it to skip it for a while, or to remove it:

```ts
const gravity = engine.addSystem('fixed-step', gravitySystem, { name: 'gravity' })

gravity.enabled = false // Skip it for now.
engine.removeSystem(gravity)
```

If a system throws, the engine reports it once in the console and in the `error` event. The game goes on, and the system runs again at the next frame.

## Teleport without a slide

The engine draws a node between its last two positions, so that `fixed-step` looks smooth on a 144 Hz screen. A node that you send to another place would slide across the screen for one step. Call `engine.snap` to avoid it:

```ts
transform.data.x[player] = checkpoint.x
transform.data.y[player] = checkpoint.y
engine.snap(player)
```

Your systems always read the real positions, except in the `render` phase. [One frame](./architecture#one-frame) has the details.

The engine computes the world positions, `worldX` and `worldY`, once per frame. If a `fixed-step` system has to read where a child node has just moved, call `engine.updateWorldTransforms()` first.

Once several of your systems belong together, [make a plugin of them](./plugins).
