---
layout: home
titleTemplate: A small 2D game engine for TypeScript
---

```ts
import { Collider, forEachContactStarted } from '@ineka/collision'
import { createNode, destroyNode, Transform } from '@ineka/engine'
import { Body } from '@ineka/physics'
import { Sprite } from '@ineka/pixi'

// A thing is a node with traits.
createNode(engine, [
  Coin(),
  Transform({ x: 320, y: 40 }),
  Sprite({ texture: 'coin' }),
  Collider({ radius: 8 }),
  Body({ bounce: 0.6 }),
])

// A system is a rule for every node that has them.
engine.addSystem('fixed-step', () => {
  forEachContactStarted(engine, Player, Coin, (player, coin) => {
    destroyNode(engine, coin)
  })
}, { name: 'collect', after: 'collision' })
```
