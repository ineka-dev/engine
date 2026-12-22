---
description: Life points, a moment of safety after each hit, life bars
---

# Health and damage

Life points, a moment of safety after each hit, and a bar above the head.

<Example name="health" region="health" keys="Walk into the saws with the arrows" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

## Hurt something

`hurt` is a plain function that you call from your rules. It works on any node with a `Health`: the player, an enemy, a crate.

```ts
forEachContact(engine, Player, Saw, (player, saw) => {
  hurt(engine, player, engine.get(Saw).data.damage[saw])
})
```

This rule uses `forEachContact`, which runs at each step while they touch. A player who stays in the saw gets hurt again when the second of safety ends.

::: warning Without safeTime, one touch kills
A contact lasts for many steps. At 60 steps per second, 20 points of damage take the 100 points in less than a tenth of a second. Either give a time of safety, or use `forEachContactStarted` for things that hit once, such as a bullet.
:::

For poison or fire, count per second and skip the safety: `value[id] -= 10 * delta`.

## Show it

The bar is a child of the player, so it follows without code. Its system reads the health of its parent:

```ts
const HealthBar = defineTrait({ width: 40 }, { name: 'HealthBar', requires: [Transform, Shape] })

const barSystem = defineSystem([HealthBar, Shape], (engine, delta, id, bar, shape) => {
  const owner = engine.graph.parent[id]
  const { value, max } = engine.get(Health).data
  shape.data.width[id] = bar.data.width[id] * value[owner] / max[owner]
  shape.data.color[id] = value[owner] > 40 ? '#4ade80' : '#f87171'
})
```

With `anchorX: 0`, the bar shrinks towards its left side. If your player turns, put the bar in a node of its own and copy the position instead, or the bar turns too.

## Die

Decide what happens in one place, after the damage of the step:

```ts
const deathSystem = defineSystem([Health], (engine, delta, id, health) => {
  if (health.data.value[id] > 0)
    return
  if (hasTrait(engine, id, Player))
    void restartScene(engine)
  else
    destroyNode(engine, id)
})

engine.addSystem('fixed-step', deathSystem, { name: 'death', after: 'rules' })
```

An enemy that vanishes looks like a bug. Remove its `Collider` and its `Enemy` trait, play a [tween](./tween) or an animation, and destroy it at the end. The [tutorial](./tutorial#_6-make-it-feel-good) does this with its bricks.

## Make the player feel it

A hit needs more than a number that goes down. Blink, shake the screen with [`shakeCamera`](./camera), play a [sound](./audio), and stop time for a moment:

```ts
engine.time.scale = 0.05
setTimeout(() => engine.time.scale = 1, 60)
```
