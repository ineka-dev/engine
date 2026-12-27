---
description: Fields and their types, traits that need other traits, hooks, references to nodes, saved fields
---

# Traits

You define a trait once. Each node that has it gets its own values.

```ts
export const Health = defineTrait({ value: 100, max: 100 }, { name: 'Health' })
```

The name appears in errors and in the [editor](./editor), and [saved games](./saving) need it.

## Choose the fields

The default value decides the type:

| You write | You read | Notes |
| --- | --- | --- |
| `speed: 100` | a number | 32 bits, about 7 digits |
| `points: i32()` | a whole number | Exact up to 2 billion |
| `startedAt: f64()` | a number | 64 bits, for dates and big sums |
| `isOpen: false` | `0` or `1` | Write `isOpen[id] = 1` |
| `label: 'Door'` | a string | |
| `items: [] as string[]` | an array | A copy per node. Also plain objects, `Map` and `Set` |
| `target: nodeRef()` | a reference | See [References to nodes](#references-to-nodes) |

For an instance of a class, use `null`: `graphics: null as Graphics | null`. Nodes would share any other default.

::: warning Plain numbers are rounded
After `speed: 0.1`, you read `0.10000000149`. Compare with a margin, or use `f64()`.
:::

## Label a node

A trait without fields says what a node is, or what state it is in:

```ts
const Frozen = defineTrait({}, { name: 'Frozen' })

addTrait(engine, enemy, Frozen)
removeTrait(engine, enemy, Frozen)

const enemiesLeft = engine.query(Enemy).activeNodeCount
```

## Ask for other traits

`autoAdd` brings the missing traits with their default values:

```ts
export const Thruster = defineTrait({ power: 200 }, {
  name: 'Thruster',
  autoAdd: [Transform, Velocity],
})
```

`requires` throws an error instead. Use it when a default value would hide a mistake.

## React when a trait comes or goes

Here the picture turns blue with `Frozen`, wherever you freeze the enemy:

```ts
engine.get(Frozen).onAdd((id) => {
  engine.get(Sprite).data.tint[id] = '#7aa2ff'
})
engine.get(Frozen).onRemove((id) => {
  engine.get(Sprite).data.tint[id] = '#ffffff'
})
```

`onAdd` runs after the values are set. `onRemove` runs while you can still read them, also when you destroy the node. Both return a function that stops them.

::: details In which order does everything happen?
When a node **receives** a trait, the engine checks `requires`, adds the missing `autoAdd` traits, writes the values, then calls the `onAdd` hooks.

When you **destroy** a node, the engine goes through its descendants, children first. For each one it emits `nodeDestroyed` with all the traits in place, then removes them one by one and calls `onRemove`. In `onRemove`, other traits of the node may be gone. If you need several, use `engine.on('nodeDestroyed', …)`.

Hooks run at once, in the middle of a system. A scene or a plugin takes its hooks with it when it ends.
:::

## References to nodes

The engine gives the number of a destroyed node to a new one. A missile that remembers "node 12" could end up chasing a coin. Keep a **reference**:

```ts
const Missile = defineTrait({ target: nodeRef(), speed: 260 }, { name: 'Missile' })

createNode(engine, [Transform(), Missile({ target: getNodeRef(engine, enemy) })])

const missileSystem = defineSystem([Missile, Transform], (engine, delta, id, missile, transform) => {
  const { x, y } = transform.data
  const target = resolveNodeRef(engine, missile.data.target[id])
  if (target === NO_NODE) {
    destroyNode(engine, id) // The target is gone.
    return
  }
  const angle = Math.atan2(y[target] - y[id], x[target] - x[id])
  x[id] += Math.cos(angle) * missile.data.speed[id] * delta
  y[id] += Math.sin(angle) * missile.data.speed[id] * delta
})
```

Inside one system, plain numbers are safe: the engine waits for its end before it uses a number again.

::: details How does a reference know that its node is gone?
The engine counts how many times it has freed each number. A reference packs that count with the node: `count * 2 ** 24 + node`. If the count has changed, `resolveNodeRef` returns `NO_NODE`.

This sets the limit of 16,777,216 nodes per engine. `nodeRef()` also tells [`saveScene`](./scenes) that the field holds a node, so it points to the right one after a load.
:::

## Make a field smooth

Rules run 60 times per second, and a screen can show 144 frames. The engine draws a node between its last two positions. For a field that you draw yourself, ask for the same:

```ts
export const Wheel = defineTrait({ angle: 0, pressure: 1 }, {
  name: 'Wheel',
  interpolate: { angle: 'angle', pressure: 'number' },
})
```

Change the field in `fixed-step` and read it in the `render` phase. `'angle'` takes the short way around. After a jump in value, call [`engine.snap(node)`](./queries#teleport-without-a-slide).

## Leave fields out of saved games

[`saveScene`](./scenes) writes all the named traits. Mark what it should skip:

```ts
export const Turret = defineTrait({
  range: 100,
  aim: 0, // Computed at each step
}, { name: 'Turret', transient: ['aim'] })
```

`transient: true` skips the whole trait.

## Help the editor

Tell the editor how to show a field:

```ts
export const Lamp = defineTrait({ power: 0.5, timer: 0 }, {
  name: 'Lamp',
  editor: {
    fields: {
      power: { type: 'slider', min: 0, max: 1 },
      timer: { readonly: true },
    },
  },
})
```
