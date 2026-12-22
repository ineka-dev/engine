---
description: "The model of the engine: create nodes, define traits, write systems, attach children. Read it first"
---

# Nodes, traits and systems

You build an Ineka game from three pieces: a **node** is a thing in your game, a **trait** is data on that thing, and a **system** is a function that changes the data.

<Example name="hello" keys="F2 opens the editor" />

Read the file from the bottom. The system asks for the nodes that have both `Transform` and `Spin`, and turns each one a little further. Give `Spin` to a second node and it turns too, with no other change.

## Nodes

`createNode` returns a number. That number is the node: it has no class and no methods, so you pass it to functions.

```ts
const coin = createNode(engine, [Transform({ x: 40 }), Coin()])

addTrait(engine, coin, Spin, { speed: 3 })
hasTrait(engine, coin, Spin) // true
removeTrait(engine, coin, Spin)
destroyNode(engine, coin)
```

You can add and remove traits while the game runs. Take `Spin` away from a coin and it stops turning at the next frame.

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

Notice the order: `data.value[enemy]` and not `enemy.value`. Ineka keeps one array for each field, and the node is the index in that array. If you come from Unity, Godot or Phaser, this will surprise you first. [Traits](./advanced-traits) shows what else a field can hold.

A trait without any field is a label. `defineTrait({}, { name: 'Enemy' })` is enough to say "this one is an enemy" and to find all of them.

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

`addChild` attaches a node to another one. The child moves, turns and grows with its parent.

<Example name="orbits" keys="The moon belongs to the planet, and the planet to the sun" />

The same `Spin` system turns the sun and the planet. The planet travels around because it hangs from something that turns.

Destroy a parent and you destroy its children with it.

## One job for each trait

Give each behaviour its own small trait, then combine them. In this rain, `Falling` knows nothing about `Lifetime`:

<Example name="lifetime" keys="Open the editor and watch the number of nodes: it stays around 15" />

You can now put `Lifetime` on bullets, sparks and floating damage numbers. The other way, a `RainDrop` trait that holds both the speed and the time left, works until you need one without the other.

## What trips people up

::: warning Node numbers come back
After `destroyNode(engine, 12)`, the engine can give 12 to a new node. If you keep a node for later, keep a reference with `getNodeRef` and read it with `resolveNodeRef`, which returns `-1` once the node is gone. See [References to nodes](./advanced-traits#references-to-nodes).
:::

- **Booleans come back as `0` and `1`.** Write `data.isOpen[door] = 1` and `if (data.isOpen[door])`. TypeScript refuses `= true`.
- **A new node joins the queries when the current system ends.** You can create and destroy nodes inside a loop without breaking it.
- **Two engines share trait definitions, but no data.** That is how the tests on this site run next to each other.

Ready for something you can win? [Build your first game](./tutorial).
