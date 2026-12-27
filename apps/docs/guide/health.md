---
description: Life points, a time of safety after each hit, healing, a life bar, death and hit-stop
---

# Health and damage

Life points, a time of safety after each hit, and a bar above the node. Copy the blocks that you need.

## Hurt something

`Health` works on any node: the player, an enemy, a crate.

```ts
const Health = defineTrait({ value: 100, max: 100, safeTime: 0 }, { name: 'Health' })

/** Returns whether the hit counted. */
function hurt(engine: Engine, node: NodeId, damage: number): boolean {
  const { value, safeTime } = engine.get(Health).data
  if (safeTime[node] > 0)
    return false
  value[node] = Math.max(0, value[node] - damage)
  safeTime[node] = 1
  return true
}
```

`safeTime` protects the node for one second after a hit. This system counts it down and makes the node blink:

```ts
const healthSystem = defineSystem([Health, Display], (engine, delta, id, health, display) => {
  const { safeTime } = health.data
  safeTime[id] = Math.max(0, safeTime[id] - delta)
  display.data.alpha[id] = Math.floor(safeTime[id] * 20) % 2 ? 0.3 : 1
})

engine.addSystem('step', healthSystem, { name: 'health' })
```

Call `hurt` from your rules, after the [collisions](./collision):

```ts
engine.addSystem('fixed-step', (engine) => {
  forEachContact(engine, Player, Spike, player => hurt(engine, player, 20))
}, { name: 'rules', after: ['collision', 'physics'] })
```

`forEachContact` runs 60 times per second, so one touch would kill without the time of safety. For what hits once, such as a bullet, use `forEachContactStarted`.

For poison or fire, count per second and skip the safety: `value[id] -= 5 * delta`. To heal, stop at the maximum: `value[id] = Math.min(max[id], value[id] + 20)`.

::: details Two hits in the same step
The first hit wins, and `safeTime` refuses the others. To keep the strongest one, collect the damage in the rules and apply it once, in a system that runs after them:

```ts
const Hit = defineTrait({ damage: 0 }, { name: 'Hit' })

// In each rule: keep the strongest.
damage[player] = Math.max(damage[player], 40)

const hitSystem = defineSystem([Hit, Health], (engine, delta, id, hit) => {
  if (hit.data.damage[id] > 0)
    hurt(engine, id, hit.data.damage[id])
  hit.data.damage[id] = 0
})
```
:::

## Show it

The bar is a child of its owner, so it follows without code. `anchorX: 0` makes it shrink towards its left side:

```ts
const HealthBar = defineTrait({ width: 40 }, { name: 'HealthBar' })

const barSystem = defineSystem([HealthBar, Shape], (engine, delta, id, bar, shape) => {
  const owner = engine.graph.parent[id]
  const { value, max } = engine.get(Health).data
  shape.data.width[id] = bar.data.width[id] * value[owner] / max[owner]
})

const bar = createNode(engine, [
  HealthBar(),
  Transform({ x: -20, y: -30 }),
  Shape({ width: 40, height: 6, color: '#2aab60', anchorX: 0 }),
])
addChild(engine, player, bar)
engine.addSystem('step', barSystem, { name: 'health-bars' })
```

## Die

Decide what happens in one place, after the damage of the step. `restartScene` comes from [`@ineka/scene`](./scenes):

```ts
const deathSystem = defineSystem([Health], (engine, delta, id, health) => {
  if (health.data.value[id] > 0)
    return
  if (engine.has(id, Player))
    void restartScene(engine)
  else
    destroyNode(engine, id)
})

engine.addSystem('fixed-step', deathSystem, { name: 'death', after: 'rules' })
```

## Make the player feel it

When `hurt` returns `true`, [shake the camera](./camera#shake-the-view), play a [sound](./audio), or slow the game down for a moment:

```ts
engine.time.scale = 0.05
setTimeout(() => engine.time.scale = 1, 60)
```

`setTimeout` counts real time. [`wait`](./tween#animate-something-else) would slow down with the game.
