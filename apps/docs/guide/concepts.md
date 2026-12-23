---
description: "The model of the engine: create nodes, define traits, write systems, attach children. Read it first"
---

# Nodes, traits and systems

You build an Ineka game from three pieces. A **node** is a thing in your game, such as a player or a coin. A **trait** is data on that thing, such as its position. A **system** is a function that changes the data while the game runs.

<Example name="hello" keys="One node, and a system that turns it" try="set speed to 8" />

The system asks for the nodes that have both a `Transform` and a `Spin`, and turns each one a little further. Give `Spin` to a second node and it turns too, with no other change.

## Nodes

`createNode` returns a number. That number is the node: it has no class and no methods, so you pass it to functions.

```ts
const coin = createNode(engine, [Transform({ x: 40 }), Coin()])

addTrait(engine, coin, Spin, { speed: 3 })
hasTrait(engine, coin, Spin) // true
removeTrait(engine, coin, Spin)
destroyNode(engine, coin)
```

You can add and remove traits while the game runs. Take `Spin` away from a coin and it stops turning.

## Traits

`defineTrait` lists the fields and their default values:

```ts
const Health = defineTrait({ value: 100, max: 100 }, { name: 'Health' })
```

You read a field through the engine, with the number of the node:

```ts
const { data } = engine.get(Health)
data.value[enemy] -= 10
```

Notice the order: `data.value[enemy]` and not `enemy.value`. Ineka keeps one array for each field, and the node is the index in that array.

A trait without any field is a label. `defineTrait({}, { name: 'Enemy' })` is enough to say "this one is an enemy" and to find all of them. [Traits](./advanced-traits) shows what else a field can hold.

## Systems

`defineSystem` calls your function once for each node that has the traits you list:

```ts
const regenSystem = defineSystem([Health], (engine, delta, id, health) => {
  const { value, max } = health.data
  value[id] = Math.min(max[id], value[id] + 5 * delta)
})

engine.addSystem('fixed-step', regenSystem, { name: 'regen' })
```

`delta` is the time since the last run, in seconds. Multiply speeds by it and the game keeps the same pace on a 60 Hz and a 144 Hz screen.

A system can also be a plain function that receives the engine and `delta`. Use that form for rules about the whole game, such as "restart when no brick is left".

::: details How this compares with other entity component systems
| | Values of a component | Iterate over two components | Add or remove one |
| --- | --- | --- | --- |
| Archetypes (Unity DOTS, Bevy tables) | Packed, in one table for each combination of components | Fastest: memory read in a line | Copies the entity to another table |
| Packed sparse sets (EnTT) | Packed for each component | Looks up the second component | Constant time |
| Ineka | At the index of the node, with holes | Jumps from index to index | Constant time, and no value moves |

The list of the nodes that have a trait is a sparse set, and the values are not packed with it. This gives short code, `x[id]`, and cheap changes, which suit games that add and remove `Frozen` or `Collider` all the time. In exchange, 200 nodes spread over 10,000 cells use the cache of the processor badly. With a million entities, choose archetypes.

It also removes a safety net. `data.value[tree]` gives a number even if the tree has no `Health`: the default value, or what the last node with this number left there. Ask `hasTrait` when you are not sure.

[How it works inside](./architecture) goes further, and the source is short: [`Trait.ts`](https://github.com/ineka-dev/engine/blob/main/packages/engine/src/core/Trait.ts), [`Query.ts`](https://github.com/ineka-dev/engine/blob/main/packages/engine/src/core/Query.ts).
:::

### Pick a phase

The first argument of `addSystem` says when your system runs in a frame:

| Phase | Put here |
| --- | --- |
| `input` | Reading a device. The input packages do this for you |
| `fixed-step` | Movement, collisions and rules. It runs 60 times per second on any screen |
| `step` | Effects that follow the screen, such as a glow that pulses |
| `transform` | Code that needs the final world positions of this frame |
| `render` | Drawing. The renderer does this for you |

Choose `fixed-step` when you hesitate. Two players on two computers then get the same jump height, and your [tests](./testing) give the same result at each run.

## Children

`addChild` attaches a node to another one. The child moves, turns and grows with its parent:

```ts
const tank = createNode(engine, [Transform({ x: 320, y: 180 }), Shape({ width: 60, height: 40 })])
const turret = createNode(engine, [Transform({ y: -10 }), Shape({ width: 10, height: 40 })])
addChild(engine, tank, turret)
```

The `x` and `y` of the turret count from the center of the tank. Read `worldX` and `worldY` in `Transform` to know where it is in the world. The engine computes them once per frame, in the `transform` phase. If a system needs them earlier, call `engine.updateWorldTransforms()`.

Destroy a parent and you destroy its children with it.

## One job for each trait

Give each behaviour its own small trait, then combine them. A `Lifetime` trait that destroys its node after some seconds works for bullets, smoke and floating numbers:

```ts
const Lifetime = defineTrait({ seconds: 1 }, { name: 'Lifetime' })

const lifetimeSystem = defineSystem([Lifetime], (engine, delta, id, lifetime) => {
  lifetime.data.seconds[id] -= delta
  if (lifetime.data.seconds[id] <= 0)
    destroyNode(engine, id)
})
```

A `Bullet` trait that also holds the time left works until you need one without the other.

## What trips people up

::: warning Node numbers come back
After `destroyNode(engine, 12)`, the engine can give 12 to a new node. If you keep a node for later, keep a [reference](./advanced-traits#references-to-nodes) instead.
:::

- **Booleans come back as `0` and `1`.** Write `data.isOpen[door] = 1` and `if (data.isOpen[door])`. TypeScript refuses `= true`.
- **A new node joins the queries when the current system ends.** You can create and destroy nodes inside a loop without breaking it.
- **Two engines share trait definitions, but no data.** Tests can run several games next to each other.

::: details Which changes does a system see at once?
Values and traits change immediately. Lists wait for the end of the system:

| After this line in a system | You see it |
| --- | --- |
| `data.value[id] = 5` | At once |
| `addTrait(engine, id, Frozen)`, then `hasTrait` | At once |
| `destroyNode(engine, id)`, then `hasTrait` | At once: the node has no trait left |
| The same two, in the list of `engine.query(…)` | When the system ends |

`defineSystem` handles the gap for you: once something has changed during the loop, it skips the nodes that were destroyed or lost a trait. In a loop of your own, call `query.matches(id)`.

Outside of a system, for example in a click listener of the page, queries change at each line. Wrap your code in `engine.batch(() => { … })` to get the behaviour of a system.
:::

Next: [build your first game](./tutorial).
