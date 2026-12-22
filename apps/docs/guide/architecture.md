# Architecture & ECS Design

Ineka Engine is built on an **Entity Component System (ECS)** architecture, but it puts **Developer Experience (DX) First**. Underneath a composable, functional API, the engine uses flat memory buffers and integer IDs to achieve blazing fast iteration speeds with zero-closure overhead.

This page explains how the engine works under the hood and how it differs from traditional ECS frameworks (like Unity DOTS, Bevy, or Flecs).

---

## 1. The Data-Oriented Graph

Traditionally, game engines use a Scene Graph where each `TreeNode` is an object containing references to its parent, children, and properties. Ineka replaces this entirely:

- All nodes are just `Int32` numbers (IDs).
- Parent and child relationships are mapped in contiguous `Int32Array` buffers (`parent`, `firstChild`, `nextSibling`).
- Object allocation overhead is eliminated.
- Node creation and destruction is handled using an Amortized Doubling algorithm and an ID recycling pool.

---

## 2. Traits (Sparse Set ECS)

Ineka uses **Traits** as its flavor of ECS. 

When you use `defineTrait`, you pass a schema. The engine dynamically allocates arrays for each property in the schema:
- `number` values become `Float32Array`.
- `boolean` values become `Uint8Array`.
- `object` or `string` values become standard arrays.

To maintain **O(1)** performance for adding and removing traits, each Trait acts as a **Sparse Set**. The dense array of active nodes ensures that the engine's main loop iterates sequentially through memory without executing costly closures or checking if a node is active.

### Archetypes vs Sparse Sets
Many modern ECS engines use **Archetypes** (grouping entities with the exact same combination of components in chunks). 
- *Pro:* Iterating over a specific query is incredibly fast because all data is perfectly contiguous.
- *Con:* Adding or removing a component at runtime causes "Archetype Fragmentation," forcing the engine to copy the entire entity's memory to a new chunk.

Ineka uses **Sparse Sets** for isolated memory arrays. Adding or removing a Trait dynamically at runtime is an instant O(1) operation. You can dynamically tag entities with states (like `Poisoned`) without triggering massive memory copies.

---

## 3. The Composable API

Despite the hardcore performance optimizations under the hood, writing game logic remains extremely simple. Using the KaplayJS-inspired composable API, you construct entities by passing an array of trait initializers:

```typescript
// It feels like a high-level library!
import { createNode, Engine, Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'

const engine = new Engine()
const playerId = createNode(engine, [
  Transform({ x: 100, y: 100 }),
  Velocity({ x: 5, y: 0 })
])
```

### Traits vs Components
In traditional ECS, components are strictly dumb data. If a `Collider` requires a `Transform`, the developer must remember to attach both. In Ineka, Traits can define an `autoAdd` array, allowing the engine to implicitly bundle required dependencies when a node is created.

---

## 4. Direct Memory Access via Callbacks

In many ECS engines, systems must manually iterate over arrays of data, extracting the exact indices for each component using complex archetype iterators.

Ineka provides `defineSystem` as a higher-order function that handles the query iteration for you, while still giving you direct, zero-cost access to the raw Flat Array memory underneath (`Float32Array`).

```typescript
export const movementSystem = defineSystem(
  [Transform, Velocity],
  (engine, delta, nodeId, transform, velocity) => {
    // Direct memory access! Zero abstraction overhead.
    transform.data.x[nodeId] += velocity.data.x[nodeId] * delta
    transform.data.y[nodeId] += velocity.data.y[nodeId] * delta
  }
)
```

You get the ease-of-use of a Kaplay-style system callback, combined with the pure data-oriented performance of a Structure of Arrays (SoA). Notice we write `transform.data.x[nodeId]` instead of `Transform[nodeId].x` — this guarantees the engine stays cache-friendly.
