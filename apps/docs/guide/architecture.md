---
description: How the engine stores nodes and keeps queries up to date, and what one frame does
---

# How it works inside

You can make games without this page. Read it to understand why a system is slow, or to contribute.

## A node is an index

A node is a number, and its data is in arrays at that index. Here are three enemies, the nodes 1, 3 and 4:

| Index | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| `Transform.x` | 0 | 120 | | 340 | 85 | |
| `Transform.y` | 0 | 200 | | 200 | 60 | |
| `Enemy.speed` | | 40 | | 55 | 40 | |

After you destroy node 3, a new node can be number 3 again. A [reference](./advanced-traits#references-to-nodes) adds a counter to the number to tell them apart.

This design costs memory: 40 kB per number field for the default room of 10,000 nodes. A game with 20 traits and 30 queries uses about 6 MB. When it needs more nodes, the engine doubles its arrays. `initialCapacity` sets the first size.

## Two lists for each trait

Each trait keeps the list of its nodes, `activeNodes`, without holes:

| | 0 | 1 | 2 | |
| --- | --- | --- | --- | --- |
| `activeNodes` of `Enemy` | 1 | 3 | 4 | |
| After you destroy node 1 | 4 | 3 | | The last one takes its place |

Adding and removing take the same time with ten nodes and ten thousand. The list is not sorted.

::: details Sparse sets and signatures
A second array, `sparse`, tells where each node is in `activeNodes`. The pair is a **sparse set**:

```ts
// Has node 7 this trait?
sparse[7] !== NO_NODE

// Remove node 7: the last node takes its place.
const last = activeNodes[--activeNodeCount]
activeNodes[sparse[7]] = last
sparse[last] = sparse[7]
sparse[7] = NO_NODE
```

Each node also has a **signature**, with one bit per trait. A query has a mask of what it wants. If `Transform` is trait 0, `Enemy` 3 and `Frozen` 5:

```txt
                       Frozen   Enemy      Transform
signature of the node    1   0   1   0   0   1
mask of the query        0   0   1   0   0   1
both                     0   0   1   0   0   1   = the mask: it matches
```

`(signature & mask) === mask` is one operation, for one trait or for thirty. Past 32 traits, the engine adds a second array of signatures.

The unsorted list makes a loop jump in memory. Over 10,000 nodes in random order, we measure no clear difference. Over 200,000, a loop takes 1.5 to 2 times longer.

The code is in [`packages/engine/src/core`](https://github.com/ineka-dev/engine/tree/main/packages/engine/src/core).
:::

## Queries stay up to date

`engine.query(Transform, Enemy)` builds its list once. When a node gains or loses a trait, the engine updates the queries that this changes. Inside a system, it waits for the end of the system, and it does not reuse the numbers of destroyed nodes before then.

## One frame

At each frame of the screen, `engine.step()` runs the phases in this order:

```txt
input        read the devices
fixed-step   0, 1 or several times, 1/60 s each
step         once
transform    compute the world positions, parents first
render       draw
```

On a 144 Hz screen, most frames have no fixed step. The engine draws a node between its last two positions, up to one step late, and puts the real position back after `render`. Your rules read the real ones. `new Engine({ interpolate: false })` turns this off.

A frame longer than 0.25 s counts as 0.25 s, so the game does not try to catch up after a stay in another tab.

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

The time left after the last step stays for the next frame, and `time.alpha` tells how much, from 0 to 1.

The limit of 0.25 s means 15 steps per frame at most, at normal speed. A game that is too heavy slows down, and the page does not freeze.

`time.scale = 0.1` makes steps rarer. Each one still covers 1/60 s, so physics give the same result in slow motion.
:::

## Choices, and what they cost

**Sparse sets, where Bevy and Unity DOTS use archetypes.** Archetypes read memory in a straight line, and move an entity when its components change. In Ineka, changing a trait is cheap and a query jumps around in the arrays.

**Numbers in place of objects.** You write `x[id]`, which is less pretty than `enemy.x`. In return, the engine knows where your data is, so saves, the editor and tests need no code from you.

**Arrays of numbers for memory, more than for speed.** A loop over plain objects takes about the same time. [Performance](./performance) has the numbers.
