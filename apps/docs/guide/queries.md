---
description: Your own loops, finding one node, creating and destroying in a loop, the order of systems and phases
---

# Queries and systems

A query is the list of nodes that have the traits you ask for. [Nodes, traits and systems](./concepts) shows how `defineSystem` goes through that list for you. This page is for the day you need the list itself: to compare nodes, to find one of them, or to create and destroy them on the way.

<Example name="queries-crowd" region="spread" keys="Arrows move the blue one. The red ones follow you and push each other apart" touch="ArrowLeft ArrowRight ArrowUp ArrowDown" />

`defineSystem` gives you one node at a time. Here each enemy looks at all the other ones, so the system is a plain function with two loops.

## Write your own loop

`engine.query` takes traits and returns a `Query`:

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

You can call `engine.query` in each frame. The engine builds the list the first time, keeps it, and updates it when a node gains or loses one of the traits. No search happens after that.

::: warning Stop at activeNodeCount
`activeNodes` is longer than the list: it has room for all the nodes of the engine. A `for…of` loop would go on into old numbers. The order of the nodes also changes when one of them leaves, so do not rely on it.
:::

### Which one is faster?

Your own loop is, because it saves one function call for each node. On a Ryzen 7 7800X3D with Node 26, moving 10,000 nodes takes 0.028 ms with the loop above and 0.085 ms with `defineSystem`. A frame at 60 Hz lasts 16.7 ms, so choose the one that reads better. [Performance](./performance) shows how to measure your game.

## Pick the right tool

| You want | Use |
| --- | --- |
| The same thing for each node | `defineSystem` |
| To compare nodes with each other, or to stop early | Your own loop |
| The player, the ball, the camera | The first node of a query, see below |
| The nodes with one trait and without another | A loop, and `hasNode` to skip some |
| What touches what | [`@ineka/collision`](./collision), which does not check each pair |

## Find one node

There is one player. Ask for the query and take the first node:

```ts
const players = engine.query(Transform, Player)
if (players.activeNodeCount === 0)
  return
const player = players.activeNodes[0]
```

Keep the check on `activeNodeCount` if the player can die. In an empty query, `activeNodes[0]` still holds a number: the last player, or `0`, which is the root node.

## Read several queries

A system can ask for as many queries as it needs. This one gives each tower the closest enemy:

```ts
function aimSystem(engine: Engine): void {
  const towers = engine.query(Transform, Tower)
  const enemies = engine.query(Transform, Enemy)
  const { x, y, rotation } = engine.get(Transform).data
  const hidden = engine.get(Hidden)

  for (let i = 0; i < towers.activeNodeCount; i++) {
    const tower = towers.activeNodes[i]
    let closest = NO_NODE
    let shortest = 200 // The range of a tower, in pixels.
    for (let j = 0; j < enemies.activeNodeCount; j++) {
      const enemy = enemies.activeNodes[j]
      const distance = Math.hypot(x[enemy] - x[tower], y[enemy] - y[tower])
      if (distance < shortest && !hidden.hasNode(enemy)) {
        closest = enemy
        shortest = distance
      }
    }
    if (closest !== NO_NODE)
      rotation[tower] = Math.atan2(y[closest] - y[tower], x[closest] - x[tower])
  }
}
```

`engine.get(Transform)` gives the data of a trait for all nodes, whichever query they come from. `NO_NODE` is `-1`, the number that no node has.

There is no query for "without a trait". `hidden.hasNode(enemy)` does that job inside the loop.

## Create and destroy in a loop

<Example name="queries-fireworks" region="explode" keys="Each rocket destroys itself and creates 40 sparks, inside the loop over the rockets" />

A query does not change while a system runs. You can create nodes, destroy them, and add or remove traits in the middle of a loop. The engine updates the queries when the system ends, and the new sparks then join them.

The data does change at once. If an earlier turn of your loop destroyed a node, `defineSystem` skips it for you. In your own loop, ask `matches`:

```ts
for (let i = 0; i < bombs.activeNodeCount; i++) {
  const bomb = bombs.activeNodes[i]
  if (!bombs.matches(bomb))
    continue // Another bomb has destroyed it in this loop.
  explode(engine, bomb)
}
```

The count waits for the end of the system too. After you destroy the last ball, `activeNodeCount` still says 1. You have two ways to know that it is gone:

- Count in a system that runs after the one that destroys.
- Read `engine.get(Ball).activeNodeCount`, the count of the trait itself, which changes at once.

::: tip Outside of a system
In an event listener or a timer, queries change at each `createNode` and `destroyNode`. Put your loop in `engine.batch(() => { … })` to get the same protection there.
:::

If one system creates thousands of nodes, read `transform.data.x` again after you create some. The engine replaces its arrays with bigger ones when the game goes past `initialCapacity`, 10,000 nodes by default, and a `const { x } = transform.data` from before would point to the old one.

## Decide which system runs first

Systems of one phase run in the order you add them. Both rings below follow their ball with the same code. The system of the red ring runs too early and copies the position of the previous step:

<Example name="queries-order" region="order" keys="The red ring is one step late: up to 17 pixels at this speed" />

Name your systems, and tell which one comes first with `before` and `after`. Each takes a name or a list of names. The order in which you add them no longer matters:

```ts
engine.addSystem('fixed-step', scoreSystem, { name: 'score', after: ['movement', 'collision'] })
```

The packages name their systems too: `before: 'collision'` and `after: 'physics'` are the two that you will need most, see [Physics](./physics).

A name that nothing has is accepted, so that a plugin can mention one that you may not use. The console warns you when it looks like a mistake:

```text
System wind runs before "movment", which does not exist: did you mean "movement"?
System glow cannot run after movement: it is in the step phase, and movement in the fixed-step phase
```

If `a` waits for `b` and `b` waits for `a`, `addSystem` throws.

### Phases

`before` and `after` work inside one phase. The phases have an order of their own: `input`, `fixed-step`, `step`, `transform`, `render`. [Pick a phase](./concepts#pick-a-phase) tells what goes where. Two facts matter once you write your own loops:

- A frame can run `fixed-step` zero, one or several times, to keep 60 steps per second on any screen.
- `engine.pause()` stops `fixed-step` and `step`. The other three go on, so that a paused game still draws and still reads the keys.

## Turn a system off

`addSystem` returns the system. Keep it to skip it for a while, or to remove it:

```ts
const gravity = engine.addSystem('fixed-step', gravitySystem, { name: 'gravity' })

gravity.enabled = false // Skip it for now.
engine.removeSystem(gravity)
```

If a system throws, the engine reports it once in the console and in the `error` event, then the game goes on. The system runs again at the next frame.

## Teleport without a slide

`fixed-step` runs 60 times per second. On a 144 Hz screen, some frames have no step, and what you move there would stutter. The engine draws these nodes between their last two positions, up to one step late. Your systems read the real positions; the `render` phase alone sees the ones in between.

After a teleport, call `engine.snap`, or the player sees the node cross the screen during one step:

```ts
transform.data.x[player] = checkpoint.x
transform.data.y[player] = checkpoint.y
engine.snap(player)
```

`new Engine({ interpolate: false })` turns this off for the whole game.

The engine also computes the world positions, `worldX` and `worldY`, once per frame. If a `fixed-step` system has to read where a child node has just moved, call `engine.updateWorldTransforms()` first.

Once several of your systems belong together, [make a plugin of them](./plugins).
