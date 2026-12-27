# @ineka/collision

Tells which nodes touch in an [Ineka](https://github.com/ineka-dev/engine) game, what is around a point, and where a wall stops a character. For gravity and bounces, add [`@ineka/physics`](https://www.npmjs.com/package/@ineka/physics).

```bash
npm install @ineka/engine @ineka/collision
```

```ts
import { Collider, collisionPlugin, forEachContactStarted } from '@ineka/collision'
import { createNode, defineTrait, destroyNode, Engine, Transform } from '@ineka/engine'

const Player = defineTrait({ coins: 0 }, { name: 'Player' })
const Coin = defineTrait({}, { name: 'Coin' })

const engine = new Engine()
engine.use(collisionPlugin())

createNode(engine, [Transform(), Collider({ width: 20, height: 30 }), Player()])
createNode(engine, [Transform({ x: 100 }), Collider({ radius: 8, isSensor: true }), Coin()])

engine.addSystem('fixed-step', () => {
  forEachContactStarted(engine, Player, Coin, (player, coin) => {
    engine.get(Player).data.coins[player]++
    destroyNode(engine, coin)
  })
}, { name: 'coins', after: 'collision' })

engine.run()
```

## Options

| Option | Default | |
| --- | --- | --- |
| `unitsPerMeter` | `100` | How many units one meter is in your game: 100 for a game in pixels, 1 for a game in meters |

## Collider

| Field | Default | |
| --- | --- | --- |
| `width`, `height` | `0` | A box, centered on the node |
| `radius` | `0` | A circle when it is more than 0 |
| `outline` | `null` | The corners of a rock or a cave, from the node. With several loops, one inside of another one is a hole |
| `offsetX`, `offsetY` | `0` | Where the center of the shape is, from the node |
| `layer` | `1` | What the node is, as bits |
| `mask` | `-1` | The layers it can touch, as bits. `-1` is all of them |
| `isSensor` | `false` | Reports contacts, but blocks nothing |

## Functions

- `forEachContactStarted`, `forEachContact`, `forEachContactEnded`: react to pairs of nodes, by trait or by node
- `isTouching`: whether a node touches another one, or any node with a trait
- `queryPoint`, `queryArea`, `raycast`: find nodes
- `moveAndSlide`: move a character that walls stop

[Read the guide](https://ineka-dev.github.io/engine/guide/collision)
