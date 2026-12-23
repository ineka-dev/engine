---
description: Fields and their types, traits that need other traits, hooks, references to nodes, saved fields
---

# Traits

A trait is a list of fields that you can give to a node. You define it once, and each node that has it gets its own values.

```ts
export const Health = defineTrait({ value: 100, max: 100 }, { name: 'Health' })
```

Give each trait a name. You will see it in errors and in the [editor](./editor), and [saved games](./saving) need it.

## Choose the fields

The default value decides the type:

| You write | You read | Notes |
| --- | --- | --- |
| `speed: 100` | a number | Stored on 32 bits: about 7 digits |
| `points: i32()` | a whole number | Exact up to 2 billion |
| `startedAt: f64()` | a number | Stored on 64 bits, for dates and big sums |
| `isOpen: false` | `0` or `1` | Write `isOpen[id] = 1`, and `true` only in `Door({ isOpen: true })` |
| `label: 'Door'` | a string | |
| `items: [] as string[]` | an array | Each node gets its own copy. Plain objects, `Map` and `Set` too |
| `target: nodeRef()` | a reference | See [References to nodes](#references-to-nodes) |

A field can hold any object, including one from another library. An instance of a class is not copied, so all the nodes would share the default one. Use `null` and say what it can be: `graphics: null as Graphics | null`.

::: warning 0.1 + 0.2, with fewer digits
A plain number comes back rounded: after `speed: 0.1`, you read `0.10000000149`. Compare with a margin, or use `f64()` when you need the exact value.
:::

## Label a node

A trait without fields says what a node is, or what state it is in:

```ts
const Frozen = defineTrait({}, { name: 'Frozen' })

addTrait(engine, enemy, Frozen)
hasTrait(engine, enemy, Frozen) // true
removeTrait(engine, enemy, Frozen)

const enemiesLeft = engine.query(Enemy).activeNodeCount
```

You could write `isFrozen: false` in `Enemy` instead, and for one rule that is fine. A separate trait helps when several systems care about it, or when you want to freeze a door as well.

## Ask for other traits

Some traits make no sense alone. `autoAdd` brings the missing ones with their default values:

```ts
export const Thruster = defineTrait({ power: 200 }, {
  name: 'Thruster',
  autoAdd: [Transform, Velocity],
})
```

Use `requires` when a default value would hide a mistake. If the trait is missing, you get an error that says what to do:

```txt
Cannot add Turret: node 12 is missing the required trait Ammo.
Give it to the node first, or add it to the autoAdd of Turret (code: NODE:FAILURE)
```

## React when a trait comes or goes

Use hooks when something else has to follow a trait. Here the picture turns blue with `Frozen`, wherever the code that freezes the enemy is:

```ts
engine.get(Frozen).onAdd((id) => {
  engine.get(Sprite).data.tint[id] = '#7aa2ff'
})
engine.get(Frozen).onRemove((id) => {
  engine.get(Sprite).data.tint[id] = '#ffffff'
})
```

`onAdd` runs once the values are set. `onRemove` runs while you can still read them, and also when you destroy the node.

Both return a function that stops them. Use them to create and release what lives outside of the engine, such as a sound or an element of the page.

::: details In which order does everything happen?
When a node **receives** a trait:

1. The engine checks `requires`. If a trait is missing, you get an error and nothing has changed.
2. It adds the missing traits of `autoAdd`, each with its own hooks.
3. It writes the values, then calls your `onAdd` hooks in the order you added them.

`createNode` sorts its list first. If you give `Transform({ x: 40 })` after a trait that would add one on its own, yours is used.

When you **destroy** a node, the engine detaches it from its parent, then goes through its descendants, children before parents. For each one, it emits `nodeDestroyed` while all the traits are still there, then removes the traits one by one and calls `onRemove`. In this hook, you can read the values of the trait itself. The other traits of the node may already be gone, so use `engine.on('nodeDestroyed', …)` if you need several.

Hooks run at once, in the middle of a system, while queries wait for its end. A hook that a scene or a plugin adds is removed with it. When a hook throws, the error goes to the code that made the change.
:::

## References to nodes

A node is a number, and the engine gives the number of a destroyed node to a new one. If a missile remembers "node 12" and node 12 dies, the missile could chase a coin.

Keep a **reference** instead:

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

`resolveNodeRef` gives the node back, or `NO_NODE`, which is `-1`, once it is gone.

You need this for what you keep from one step to the next. Inside one system, plain numbers are safe: the engine does not reuse a number before the system ends.

::: details How does a reference know that its node is gone?
The engine counts how many times it has freed each number. This count is the **generation**. A reference packs both in one number:

```ts
const ref = generation * 2 ** 24 + node
```

To resolve it, the engine takes the two apart and compares the generation with the current one. If node 12 was destroyed and is now a coin, its generation went from 0 to 1, and the old reference gives `NO_NODE`. This takes two array reads, and no list of who points to whom.

The 24 bits of the node set the limit of 16,777,216 nodes in one engine. A `nodeRef()` field is a `Float64Array`, exact up to 2⁵³, which leaves 29 bits for the generation. One number would have to be freed 536 million times before a reference becomes wrong.

`nodeRef()` tells the engine one more thing: the field holds a node. [`saveScene`](./scenes) can then point it to the right node after a load, when all the numbers are different. A plain number field would keep the old one. See [`Graph.ts`](https://github.com/ineka-dev/engine/blob/main/packages/engine/src/core/Graph.ts).
:::

## Make a field smooth

Your rules run 60 times per second, and a screen can show 144 frames. The engine shows a node between its last two positions, so that it moves without stutter. Ask for the same with a field that you draw yourself:

```ts
export const Wheel = defineTrait({ angle: 0, pressure: 1 }, {
  name: 'Wheel',
  interpolate: { angle: 'angle', pressure: 'number' },
})
```

`'angle'` takes the short way around: from 350° to 10°, it turns by 20°. Change the field in `fixed-step` and read it in the `render` phase. Your rules never see the values in between.

After a jump from one value to another, call [`engine.snap(node)`](./queries#teleport-without-a-slide), or the player sees the way between them.

## Keep some fields out of saved games

[`saveScene`](./scenes) writes all the named traits. Mark what it should leave out:

```ts
export const Turret = defineTrait({
  range: 100,
  aim: 0, // Computed again at each step
}, { name: 'Turret', transient: ['aim'] })
```

`transient: true` leaves out the whole trait.

## Help the editor

You can tell the editor how to show a field. This has no cost in the released game:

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

## One trait or two?

| You have | Do |
| --- | --- |
| Fields that the same system reads together | One trait: `Health({ value, max })` |
| A behaviour that something else could use | Its own trait: `Lifetime`, `Patrol` |
| A value for the whole game, such as the score | A variable in your [scene](./scenes), or `engine.context` |

Next: [Queries and systems](./queries).
