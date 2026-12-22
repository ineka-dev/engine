# Advanced Traits

While the basic use of Traits is straightforward, Ineka provides several advanced features to help you write high-performance logic and elegant code.

---

## 1. Marker Traits (Zero-Data Traits)

A **Marker Trait** is a special kind of trait that contains no data. It acts purely as a tag or label for a Node. You define them by passing an empty object:

```ts
import { defineTrait } from '@ineka/engine'

// Marker Traits
export const Paddle = defineTrait({})
export const Enemy = defineTrait({})
export const Poisoned = defineTrait({})
```

### Why use Marker Traits?
In a Data-Oriented ECS, performance comes from querying flat arrays of data. If you add an arbitrary "type" string to your data (like `type: "enemy"`), it degrades performance. 

Instead, use Marker Traits to:
1. **Filter instantly:** `engine.query(Transform, Enemy)` instantly provides all enemies.
2. **Toggle states at runtime:** Add the `Poisoned` trait to apply a damage-over-time effect. A `poisonSystem` queries for `engine.query(Health, Poisoned)`. Healthy entities cost zero CPU overhead because they aren't even queried!

---

## 2. Trait API Helpers

You often need to check or modify traits dynamically during gameplay. Ineka provides a clean helper API:

```ts
import { addTrait, hasTrait, removeTrait } from '@ineka/engine'

// Check if a node has a trait
if (hasTrait(engine, nodeId, Render)) {
  // do something...
}

// Add a trait dynamically
addTrait(engine, nodeId, Velocity, { x: 10, y: 0 })

// Remove a trait dynamically
removeTrait(engine, nodeId, Collider)
```

---

## 3. High-Performance Hot Loops

> [!WARNING]
> The `hasTrait` helper performs a Map lookup (`engine.get(def)`) under the hood. While fast, the overhead can add up if called thousands of times per frame in a tight inner loop (like physics or collision checking).

For maximum performance inside a `System`'s inner loops, cache the `TraitInstance` outside the loop and use `.hasNode(nodeId)` directly in **O(1)** time:

```ts
import type { SystemFunction } from '@ineka/engine'
import { Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'
import { Frozen } from '../traits/Tag'

export const movementSystem: SystemFunction = (engine, delta) => {
  // 1. Get the trait instance ONCE, outside the loop
  const frozen = engine.get(Frozen)

  const query = engine.query(Transform, Velocity)
  const [transform, velocity] = query.traits
  for (let i = 0; i < query.activeNodeCount; i++) {
    const nodeId = query.activeNodes[i]

    // 2. Use the direct O(1) check in the hot path
    if (frozen.hasNode(nodeId))
      continue
    transform.data.x[nodeId] += velocity.data.x[nodeId] * delta
  }
}
```

**Rule of Thumb:** Use `hasTrait` for readability in generic game logic, and `TraitInstance.hasNode` for raw performance in global hot-loops.

---

## 4. Names and Typed Fields

Give your traits a name: it is shown in errors and in the [editor](./editor).

Numbers are stored as 32-bit floats. Use a typed field when that is not enough:

```ts
import { defineTrait, f64, i32, nodeRef } from '@ineka/engine'

export const Score = defineTrait({
  points: i32(), // Exact integers
  startedAt: f64(), // More than 7 significant digits
}, { name: 'Score' })
```

---

## 5. Remembering a Node

A node ID can be given to another node once the first one is destroyed. To keep a node in mind from one frame to the next, store a **reference**:

```ts
import { defineTrait, getNodeRef, NO_NODE, nodeRef, resolveNodeRef } from '@ineka/engine'

export const Homing = defineTrait({ target: nodeRef() }, { name: 'Homing' })

homing.data.target[missile] = getNodeRef(engine, enemy)

// Later: NO_NODE (-1) once the enemy is destroyed.
const target = resolveNodeRef(engine, homing.data.target[missile])
if (target !== NO_NODE) {
  // ...
}
```

---

## 6. Saved Data

[`@ineka/scene`](./scenes) saves traits by name, so a trait that you want to save needs one. Leave out what makes no sense in a file with `transient`:

```ts
export const Turret = defineTrait({
  range: 100,
  aim: 0, // Computed again on each step
}, { name: 'Turret', transient: ['aim'] })
```

Use `transient: true` for a trait that only holds live objects.
