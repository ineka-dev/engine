---
description: How the engine stores nodes and keeps queries up to date, and what one frame does
---

# How it works inside

You can make games without this page. Read it if you are curious, if you want to contribute, or if a system is too slow and you want to know why.

## A node is an index

The engine stores the tree in five arrays of integers: `parent`, `firstChild`, `lastChild`, `nextSibling` and `prevSibling`. Node 3 finds its parent in `parent[3]`. Creating a node takes a free number and writes in a few arrays.

A trait works the same way, with one array for each field:

```txt
node               0     1     2     3     4
Transform.x        0    40   200     0   310
Transform.y        0    80    80     0    12
Health.value       0   100     0     0    35
```

Nodes 0 and 3 have no `Transform` here, and their cells are unused memory. You pay for this design in memory: an engine that can hold 10,000 nodes gives each number field 40 kB, even if five nodes use it. In exchange, reading a value is one array access.

The arrays start with room for 10,000 nodes. When you create more, the engine makes arrays twice as big and copies the values.

::: warning Don't keep an array for later
After such a growth, `const { x } = transform.data` points to the old array. Take it again at the start of each system, and after you create nodes in a loop.
:::

## Two lists for each trait

To know who has a trait, the engine uses a **sparse set**. `activeNodes` holds the nodes that have it, side by side. A second array tells where each node is in that list.

Adding a trait writes the node at the end of the list. Removing it moves the last node into the hole. Both take the same time with ten nodes and ten thousand, and neither keeps the list sorted. For this reason, your systems must not count on the order of the nodes.

## Queries stay up to date

`engine.query(Transform, Enemy)` builds its list once. You get the same object at the next call.

Each node also has a **signature**: one bit for each trait it has. When you add or remove a trait, the engine compares the signature with the queries that use this trait and updates their lists.

It waits for the end of the current system to do so. You can destroy nodes in the middle of a loop, and the loop goes on over a list that does not move under your feet. The engine also keeps the numbers of destroyed nodes aside until that moment, so that a new node cannot take the place of a dead one inside your loop.

## One frame

At each frame of the screen, `engine.step()` runs the phases in this order:

```txt
input        read the devices
fixed-step   0, 1 or several times, 1/60 s each
step         once
transform    compute the world positions, parents first
render       draw
```

On a 144 Hz screen, most frames have no fixed step. A node that moves in `fixed-step` would stutter, so the engine shows it between its last two positions. It puts the real ones back after `render`, and your game logic sees the real ones. What you see is up to 1/60 of a second late. You can turn this off with `new Engine({ interpolate: false })`.

A frame longer than 0.25 s counts as 0.25 s. If a player comes back to your tab after lunch, the game does not try to catch up.

## Errors stay local

When a system throws, the engine prints the error, emits an `error` event and runs the other systems. A system that fails at each frame prints its message once.

You see a broken enemy instead of a frozen page. [Tests](./testing) do the opposite and stop at the first error.

## Plugins clean up after themselves

While a plugin installs itself, the engine records its systems, its listeners and its hooks. `engine.uninstall('camera')` removes them all. [Scenes](./scenes) use the same record, and that is how they clear a level. You can do it too: see [Writing a plugin](./plugins).

## Choices, and what they cost

**Sparse sets instead of archetypes.** Bevy and Unity DOTS group the entities that have the same components, so they read memory in a straight line. Changing a component means moving the entity to another group. Ineka does the reverse: changing a trait is cheap, and a query jumps around in the arrays. A game adds and removes `Frozen` or `Collider` all the time, and few browser games iterate over a million entities.

**Numbers instead of objects.** You write `x[id]`, which is less pretty than `enemy.x`. You get saves, an editor and tests without extra code, because the engine knows where all your data is.

**Arrays of numbers for memory, more than for speed.** Modern JavaScript is fast with plain objects: in our measures, a loop over objects and a loop over a query take about the same time. [Performance](./performance) has the numbers.
