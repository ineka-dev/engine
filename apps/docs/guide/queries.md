# Queries & Systems

In Ineka Engine, you apply game logic to entities (Nodes) by fetching their data. You do this through **Queries**. 

A query asks the engine for the intersection of multiple Traits. For example: "Give me every node that has both a `Transform` and a `Velocity`".

---

## 1. Reactive Queries

Under the hood, all queries in Ineka are **Reactive**. 

When you call `engine.query(...)`, the engine creates a `Query` object and caches it. As nodes gain or lose traits during gameplay, the engine automatically updates the query's internal arrays in `O(1)` time. 

This means that during your game's hot-loop, iterating over a query has absolutely zero "search" overhead. The engine already knows exactly which nodes match!

---

## 2. defineSystem (High Level)

The easiest and most common way to use queries is through `defineSystem`. This is a higher-order function that implicitly creates a query for you and provides a clean callback for each matching node.

```ts
import { defineSystem, Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'

export const movementSystem = defineSystem(
  // 1. Declare the required traits
  [Transform, Velocity],
  // 2. The callback is executed once per matching node, per frame
  (engine, delta, nodeId, transform, velocity) => {
    // 3. Mutate the data directly in the flat arrays!
    transform.data.x[nodeId] += velocity.data.x[nodeId] * delta
    transform.data.y[nodeId] += velocity.data.y[nodeId] * delta
  }
)
```

**When to use:** Use `defineSystem` for 90% of your game logic (movement, rendering, input handling, etc.). It perfectly balances developer experience and data-oriented performance.

---

## 3. Manual Queries (Low Level)

Sometimes, `defineSystem` is not enough. It happens when you compare nodes with each other: the closest enemy, or neighbors that push each other. (For collisions, use [`@ineka/collision`](./collision): it does not have to check every pair.)

In these cases, you can use `engine.query()` manually to access the raw reactive query object.

```ts
import { Transform } from '@ineka/engine'
import { Enemy } from '../traits'

export function enemySystem(engine, delta) {
  // 1. Get the cached reactive query object
  const enemies = engine.query(Transform, Enemy)

  // 2. Iterate using the dense activeNodes array
  for (let i = 0; i < enemies.activeNodeCount; i++) {
    const nodeId = enemies.activeNodes[i]

    // 3. Access the raw memory arrays through the 'traits' tuple
    const transform = enemies.traits[0]

    console.log(`Node ${nodeId} is at X: ${transform.data.x[nodeId]}`)
  }
}
```

### The Query Object
The `Query` object returned by `engine.query()` contains:
- `.activeNodeCount`: The exact number of nodes currently matching the query.
- `.activeNodes`: An `Int32Array` containing the IDs of all matching nodes.
- `.traits`: A tuple containing the `TraitInstance`s you requested, in the exact same order. You use this to access the raw data arrays (like `traits[0].data.x[nodeId]`).

**Rule of Thumb:** Always loop from `0` to `activeNodeCount`. The `activeNodes` array is pre-allocated to the maximum engine capacity, so you should only iterate up to the active count.

---

## 4. Creating and Destroying Nodes in a System

Queries **do not change while a system runs**. You can create nodes, destroy them, and add or remove traits inside a loop: the queries are updated when the system ends.

The data itself changes at once. In a loop over several nodes, one of them may have been destroyed by an earlier turn: `defineSystem` skips it for you, and a manual loop checks it with `hasNode`:

```ts
if (!transform.hasNode(otherId))
  continue // Destroyed earlier in this system
```

The count does not change either: after `destroyNode`, `activeNodeCount` still has the node until the system ends. To know whether the last ball is gone, count in a system that runs after the one that destroys them.

---

## 5. Phases

Each system runs in a phase. In a frame, they come in this order:

| Phase | For | Runs while paused |
| --- | --- | --- |
| `input` | Reading the devices | Yes |
| `fixed-step` | Game logic at a fixed rate: movement, collisions | No |
| `step` | Game logic that follows the frame rate | No |
| `transform` | World positions, computed from the local ones | Yes |
| `render` | Drawing | Yes |

```ts
const gravity = engine.addSystem('fixed-step', gravitySystem, { name: 'gravity' })

gravity.enabled = false // Skip it for now
engine.removeSystem(gravity)
```

### Order inside a phase

Systems run in the order you add them. When that is not enough, give them names and say which one comes first:

```ts
engine.addSystem('fixed-step', movementSystem, { name: 'movement' })
engine.addSystem('fixed-step', windSystem, { name: 'wind', before: 'movement' })
engine.addSystem('fixed-step', scoreSystem, { name: 'score', after: ['movement', 'collision'] })
```

A name that no system has is not an error, so a plugin can name an optional one. A loop (`a` before `b` before `a`) is refused at once.

A system that fails is reported once in the console and in the `error` event, and the game goes on.

---

## 6. Smooth Motion

`fixed-step` systems run 60 times per second, whatever the display. On a 144 Hz screen, some frames have no step, and an object moved by a step would stutter.

The engine takes care of it: it draws the objects moved in `fixed-step` between their last two positions. Your game logic never sees these positions, only the `render` phase does.

After a teleport, call `engine.snap`, or the object is seen crossing the screen for one step:

```ts
transform.data.x[player] = checkpoint.x
transform.data.y[player] = checkpoint.y
engine.snap(player)
```

To turn it off, use `new Engine({ interpolate: false })`.

World positions are computed once per frame. In a `fixed-step` system that has to read where nodes have just moved, call `engine.updateWorldTransforms()` first.
