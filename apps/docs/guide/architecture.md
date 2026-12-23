---
description: How the engine stores nodes and keeps queries up to date, and what one frame does
---

# How it works inside

You can make games without this page. Read it to understand why a system is slow, or to contribute to the engine.

## A node is an index

A node is a number. Its data is in arrays, at the index of that number. Here is a game with three enemies, the nodes 1, 3 and 4:

| Index | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| `Transform.x` | 0 | 120 | | 340 | 85 | |
| `Transform.y` | 0 | 200 | | 200 | 60 | |
| `Enemy.speed` | | 40 | | 55 | 40 | |

A trait has one array for each of its fields. Creating a node takes a free number and writes at that index. Reading `x[3]` is one access to an array.

After you destroy node 3, the next node that you create can be number 3 again. To remember a node for later, keep [a reference](./advanced-traits#references-to-nodes): it holds a counter with the number, and the counter goes up each time a node dies.

The tree of the nodes is stored in the same way, in five arrays: `parent`, `firstChild`, `lastChild`, `nextSibling` and `prevSibling`. Node 3 finds its parent in `parent[3]`.

This design costs memory. Each number field takes 40 kB for the default room of 10,000 nodes, even if five nodes use it. A game with 20 traits and 30 queries uses about 6 MB, less than one texture of 2048 × 2048 pixels on the graphics card. When a game needs more nodes, the engine makes all its arrays twice as big. Set `initialCapacity` to choose the first size.

## Two lists for each trait

To move the enemies, the engine does not look at 10,000 indexes. Each trait keeps the list of its nodes, `activeNodes`, without holes:

| | 0 | 1 | 2 | |
| --- | --- | --- | --- | --- |
| `activeNodes` of `Enemy` | 1 | 3 | 4 | |
| After you destroy node 1 | 4 | 3 | | The last one takes its place |

Adding and removing take the same time with ten nodes and ten thousand. The list is not sorted, so your systems must not count on the order of the nodes.

::: details The code behind the lists: sparse sets and signatures
A trait has a second array, `sparse`, that tells where each node is in `activeNodes`. The pair is called a **sparse set**:

```ts
// Has node 7 this trait?
sparse[7] !== NO_NODE

// Remove node 7: the last node takes its place.
const last = activeNodes[--activeNodeCount]
activeNodes[sparse[7]] = last
sparse[last] = sparse[7]
sparse[7] = NO_NODE
```

Each node also has a **signature**, with one bit for each trait. A query has the same thing for what it wants, its mask. If `Transform` is trait 0, `Enemy` 3 and `Frozen` 5:

```txt
                       Frozen   Enemy      Transform
signature of the node    1   0   1   0   0   1
mask of the query        0   0   1   0   0   1
both                     0   0   1   0   0   1   = the mask: it matches
```

`(signature & mask) === mask` is one operation, for one trait or for thirty. Past 32 traits, the engine adds a second array of signatures.

The price of the unsorted list is the jumps in memory. Over 10,000 nodes in random order, we measure no clear difference. Over 200,000, where the data no longer fits in the closest cache of the processor, a loop takes 1.5 to 2 times longer.

The code is in [`packages/engine/src/core`](https://github.com/ineka-dev/engine/tree/main/packages/engine/src/core).
:::

## Queries stay up to date

`engine.query(Transform, Enemy)` builds its list once. The next call returns the same object.

When a node gains or loses a trait, the engine updates the queries that this changes. Inside a system, it waits for the end of the system to do so. You can destroy nodes in the middle of a loop, and the list does not change under it. The numbers of the destroyed nodes also stay aside until that moment, so a new node cannot take the place of a dead one inside your loop.

## One frame

At each frame of the screen, `engine.step()` runs the phases in this order:

```txt
input        read the devices
fixed-step   0, 1 or several times, 1/60 s each
step         once
transform    compute the world positions, parents first
render       draw
```

Steps and frames do not have the same rhythm. On a 144 Hz screen, most frames have no fixed step, and a node that moves in `fixed-step` would stutter. The engine draws it between its last two positions, up to one step late, and puts the real position back after `render`. Your game logic only sees the real ones. `new Engine({ interpolate: false })` turns this off.

A frame longer than 0.25 s counts as 0.25 s. After a long stay in another tab, the game does not try to catch up.

::: details The exact order of a frame
| | What runs | While paused |
| --- | --- | --- |
| 1 | The `beforeStep` hook, then the event | Yes |
| 2 | The clock: `delta` is the time since the last frame, at most 0.25 s, times `time.scale` | `delta` is 0 |
| 3 | `input` | Yes |
| 4 | For each step that fits in the time so far: `beforeFixedStep`, then `fixed-step` | No |
| 5 | `step` | No |
| 6 | `transform`: world positions, from the real ones | Yes |
| 7 | `render`, with the positions between two steps | Yes, with the real positions |
| 8 | The real positions come back, then the `afterStep` hook and event | Yes |

The time that is left after the last step stays for the next frame, and `time.alpha` tells how much, from 0 to 1. A tolerance of a billionth of a second absorbs the rounding: 60 frames of 1/60 s give 60 steps.

The limit of 0.25 s also bounds the work, at 15 steps for each frame at normal speed. Without it, a step that takes longer than 1/60 s would make each frame longer than the one before, until the page freezes. With it, a game that is too heavy slows down.

`time.scale = 0.1` makes steps rarer, and each one still covers 1/60 s. Your physics give the same result in slow motion.
:::

## Errors stay local

When a system throws, the engine prints the error, emits an `error` event and runs the other systems. A system that fails at each frame prints its message once. [Tests](./testing) stop at the first error instead.

## Plugins clean up after themselves

While a plugin installs itself, the engine records its systems, its listeners and its hooks. `engine.uninstall('camera')` removes them all. [Scenes](./scenes) clear a level with the same record. See [Writing a plugin](./plugins).

## Choices, and what they cost

**Sparse sets instead of archetypes.** Bevy and Unity DOTS group the entities that have the same components, so they read memory in a straight line. Changing a component means moving the entity to another group. In Ineka, changing a trait is cheap, and a query jumps around in the arrays. Games add and remove `Frozen` or `Collider` all the time, and few browser games go through a million entities.

**Numbers instead of objects.** You write `x[id]`, which is less pretty than `enemy.x`. In return, the engine knows where all your data is. Saves, the editor and the tests need no code from you.

**Arrays of numbers for memory, more than for speed.** Modern JavaScript is fast with plain objects: a loop over objects and a loop over a query take about the same time. [Performance](./performance) has the numbers.
