# @ineka/physics

Simple 2D physics for [Ineka Engine](https://github.com/ineka-dev/engine): speed, gravity, bounces, friction and small stacks.

```bash
npm install @ineka/engine @ineka/collision @ineka/physics
```

```ts
import { Collider, collisionPlugin } from '@ineka/collision'
import { createNode, Engine, Transform } from '@ineka/engine'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'

const engine = new Engine()
engine.use(collisionPlugin())
engine.use(physicsPlugin({ gravity: 1000 }))

// The floor. It never moves, so it only needs a shape.
createNode(engine, [Transform({ x: 400, y: 580 }), Collider({ width: 800, height: 40 })])

// A ball that bounces.
createNode(engine, [
  Transform({ x: 100, y: 100 }),
  Collider({ radius: 12 }),
  Velocity({ x: 150 }),
  Body({ bounce: 0.7 }),
])

engine.run()
```

## Options

| Option | Default | |
| --- | --- | --- |
| `gravity` | `1000` | In pixels per second squared. A number pulls down, `{ x, y }` pulls anywhere. The default is 10 with `collisionPlugin({ unitsPerMeter: 1 })` |

## Body

| Field | Default | |
| --- | --- | --- |
| `type` | `'dynamic'` | `'dynamic'`, `'kinematic'` (pushes, is not pushed) or `'static'` |
| `mass` | `1` | More than 0 |
| `bounce` | `0` | How much speed it keeps after a hit, from 0 to 1 |
| `friction` | `0.4` | From 0 (ice) to 1 and more |
| `gravityScale` | `1` | How much gravity it feels |
| `damping` | `0` | How fast it slows down by itself |
| `lockRotation` | `false` | Never turns |

`applyImpulse` and `applyForce` push a body. Bodies are boxes and circles, and they can hit an `outline`. Joints, soft bodies and 3D are not supported.

Read the [guide](https://ineka-dev.github.io/engine/guide/physics).
