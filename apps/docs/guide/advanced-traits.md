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
| `items: [] as string[]` | an array | Each node gets its own copy |
| `target: nodeRef()` | a reference | See [References to nodes](#references-to-nodes) |

A field can hold any object, including one from another library. Give it `null` as a default and say what it can be: `graphics: null as Graphics | null`.

::: warning 0.1 + 0.2, with fewer digits
A plain number comes back rounded: after `speed: 0.1`, you read `0.10000000149`. Compare with a margin, or use `f64()` when you need the exact value.
:::

## Label a node

A trait without fields says what a node is, or what state it is in. Press Space to freeze some of these enemies:

<Example name="traits-frozen" keys="Space freezes and frees" touch="Space" lines="26-34" />

`Frozen` carries no data. You add it, you test it, and you remove it. You could write `isFrozen: false` in `Enemy` instead, and for one rule that is fine. A separate trait pays off when several systems care about it, or when you want to freeze a door as well.

```ts
addTrait(engine, enemy, Frozen)
hasTrait(engine, enemy, Frozen) // true
removeTrait(engine, enemy, Frozen)
```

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

`onAdd` runs once the values are set. `onRemove` runs while you can still read them, and also when you destroy the node:

```ts
engine.get(Enemy).onAdd(() => remaining++)
engine.get(Enemy).onRemove(() => {
  remaining--
  if (remaining === 0)
    openDoor()
})
```

Both return a function that stops them. Use them to create and release what lives outside of the engine, such as a sound or an element of the page.

## References to nodes

A node is a number, and the engine gives the number of a destroyed node to a new one. If a missile remembers "node 12" and node 12 dies, the missile could chase a coin.

Keep a **reference** instead. These four missiles chase the same target, and the slower ones explode when a faster one wins:

<Example name="traits-homing" region="missile" keys="The first missile to arrive destroys the target" />

Make a reference with `getNodeRef(engine, node)`, and store it in a `nodeRef()` field. `resolveNodeRef` gives the node back, or `-1` once it is gone. You can also write `NO_NODE` in place of `-1`.

You need this for what you keep from one step to the next. Inside one system, plain numbers are safe: the engine does not reuse a number before the system ends.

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

Now that you have the data, [Queries and systems](./queries) shows how to read a lot of it.
