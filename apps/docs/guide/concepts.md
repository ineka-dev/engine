---
description: "The model of the engine: create nodes, define traits, write systems, attach children. Read it first"
---

# Nodes, traits and systems

A **node** is a thing in your game, such as a coin. A **trait** is data on that thing, such as its position. A **system** is a function that changes the data while the game runs.

<Example name="hello" keys="Four nodes, and one system that turns them" try="change 1 + i to 8" />

## Nodes

`createNode` returns a number. You pass that number to functions:

```ts
const coin = createNode(engine, [Transform({ x: 40 }), Coin()])

addTrait(engine, coin, Spin, { speed: 3 })
hasTrait(engine, coin, Spin) // true
removeTrait(engine, coin, Spin)
destroyNode(engine, coin)
```

## Traits

`defineTrait` lists the fields and their default values:

```ts
const Health = defineTrait({ value: 100, max: 100 }, { name: 'Health' })
```

Ineka keeps one array per field, and the node is the index in that array:

```ts
const { data } = engine.get(Health)
data.value[enemy] -= 10
```

A trait without fields is a label: `defineTrait({}, { name: 'Enemy' })`. [Traits](./advanced-traits) shows what a field can hold.

## Systems

`defineSystem` calls your function for each node that has the traits you list:

```ts
const regenSystem = defineSystem([Health], (engine, delta, id, health) => {
  const { value, max } = health.data
  value[id] = Math.min(max[id], value[id] + 5 * delta)
})

engine.addSystem('fixed-step', regenSystem, { name: 'regen' })
```

`delta` is the time since the last run, in seconds. Multiply speeds by it to keep the same pace on any screen.

For a rule about the whole game, such as "restart when no brick is left", pass a plain function. It receives `engine` and `delta`.

### Pick a phase

The first argument of `addSystem` says when your system runs in a frame:

| Phase | Put here |
| --- | --- |
| `input` | Reading a device. The input packages do this |
| `fixed-step` | Movement, collisions and rules, 60 times per second on any screen |
| `step` | Effects that follow the screen, such as a glow |
| `transform` | Code that needs the world positions of this frame |
| `render` | Drawing. The renderer does this |

Choose `fixed-step` when you hesitate. Players then get the same jump on each computer, and your [tests](./testing) repeat.

## Children

A child moves, turns and grows with its parent:

```ts
const tank = createNode(engine, [Transform({ x: 320, y: 180 }), Shape({ width: 60, height: 40 })])
const turret = createNode(engine, [Transform({ y: -10 }), Shape({ width: 10, height: 40 })])
addChild(engine, tank, turret)
```

The `x` and `y` of the turret count from the tank. For its place in the world, read `worldX` and `worldY`. The engine computes them once per frame, in the `transform` phase. Call `engine.updateWorldTransforms()` if you need them earlier.

When you destroy a parent, you destroy its children.

## Keep traits small

Give each behaviour its own trait, then combine them. This one works for bullets, smoke and floating numbers:

```ts
const Lifetime = defineTrait({ seconds: 1 }, { name: 'Lifetime' })

const lifetimeSystem = defineSystem([Lifetime], (engine, delta, id, lifetime) => {
  lifetime.data.seconds[id] -= delta
  if (lifetime.data.seconds[id] <= 0)
    destroyNode(engine, id)
})
```

## What trips people up

- **Node numbers come back.** After `destroyNode(engine, 12)`, a new node can get 12. To keep a node for later, keep a [reference](./advanced-traits#references-to-nodes).
- **Booleans are `0` and `1`.** Write `data.isOpen[door] = 1`.
- **A new node joins the queries when the current system ends.** You can create and destroy nodes inside a loop.

::: details Which changes does a system see at once?
| After this line in a system | You see it |
| --- | --- |
| `data.value[id] = 5` | At once |
| `addTrait(engine, id, Frozen)`, then `hasTrait` | At once |
| `destroyNode(engine, id)`, then `hasTrait` | At once: the node has no trait left |
| The last two, in the list of `engine.query(…)` | When the system ends |

`defineSystem` skips the nodes that were destroyed or lost a trait during the loop. In a loop of your own, call `query.matches(id)`. Outside a system, queries change at each line: wrap your code in `engine.batch(() => { … })` to delay them.
:::

::: details How does this compare with other entity component systems?
| | Values of a component | Iterate over two components | Add or remove one |
| --- | --- | --- | --- |
| Archetypes (Unity DOTS, Bevy) | Packed per combination | Fastest | Copies the entity |
| Packed sparse sets (EnTT) | Packed per component | Looks up the second | Constant time |
| Ineka | At the index of the node, with holes | Jumps from index to index | Constant time, nothing moves |

Ineka suits games with thousands of nodes that change traits often. With a million entities, choose archetypes. `data.value[tree]` gives a number even if the tree has no `Health`, so ask `hasTrait` when you are not sure.
:::
