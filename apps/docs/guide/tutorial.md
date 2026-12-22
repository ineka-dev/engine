# Tutorial: Brick Breaker

In this guide, we build a small **Brick Breaker**: a paddle, a ball, bricks, a score and lives.

Three words to know:
- A **node** is one thing in the game. It is only a number.
- A **trait** is data that you give to a node, such as a position or a shape.
- A **system** is a function that runs on each step, and changes the data.

The packages bring most of the traits and systems. We write what makes this game different from another one. The complete code is in [`apps/example`](https://github.com/ineka-dev/engine/tree/main/apps/example).

```text
src/
├── actions.ts   # What the player can do
├── traits.ts    # What is what
├── nodes/       # The paddle, the ball, the bricks and the walls
├── systems/     # How they behave
├── scenes/      # A game, from start to end
└── main.ts      # Setup
```

---

## Step 1: Setup

```bash
npm install @ineka/engine @ineka/pixi pixi.js @ineka/camera @ineka/collision @ineka/physics
npm install @ineka/keyboard @ineka/gamepad @ineka/pointer @ineka/actions
npm install @ineka/assets @ineka/howler howler @ineka/scene @ineka/tween @ineka/editor
```

Each plugin adds one ability to the engine. There is no gravity in this game.

```ts
// src/main.ts
import { actionsPlugin } from '@ineka/actions'
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { cameraPlugin } from '@ineka/camera'
import { collisionPlugin } from '@ineka/collision'
import { editorPlugin } from '@ineka/editor'
import { Engine } from '@ineka/engine'
import { gamepadPlugin } from '@ineka/gamepad'
import { howlerPlugin, soundLoader } from '@ineka/howler'
import { keyboardPlugin } from '@ineka/keyboard'
import { physicsPlugin } from '@ineka/physics'
import { pixiPlugin } from '@ineka/pixi'
import { pointerPlugin } from '@ineka/pointer'
import { switchScene } from '@ineka/scene'
import * as PIXI from 'pixi.js'
import { Gameplay } from './actions'
import { Level } from './scenes/level'

async function main(): Promise<void> {
  const app = new PIXI.Application()
  await app.init({ width: 800, height: 600, backgroundColor: 0x1099BB, antialias: true })
  document.body.appendChild(app.canvas)

  const engine = new Engine()

  // What is seen and heard
  engine.use(pixiPlugin({ app }))
  engine.use(cameraPlugin())
  engine.use(howlerPlugin())
  engine.use(assetsPlugin({ loaders: [soundLoader] }))

  // What the player uses
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(gamepadPlugin())
  engine.use(pointerPlugin())
  engine.use(actionsPlugin([Gameplay]))

  // How things move
  engine.use(collisionPlugin())
  engine.use(physicsPlugin({ gravity: 0 }))

  // Press F2 to open it. Production builds do not contain it.
  engine.use(editorPlugin())

  await loadAssets(engine, { hit: 'hit.wav', break: 'break.wav', lose: 'lose.wav' })
  engine.run()
  await switchScene(engine, Level)
}

main()
```

Put three short sounds in the `public` folder: `hit.wav`, `break.wav` and `lose.wav`.

---

## Step 2: Actions

We do not ask "is the left arrow down?" but "does the player go left?". The game then works with a keyboard, a gamepad or a mouse, and the player can [change the keys](./input).

```ts
// src/actions.ts
import { defineActions } from '@ineka/actions'

/** What the player can do, whatever they play with. */
export const Gameplay = defineActions('gameplay', {
  launch: ['keyboard:Space', 'gamepad:A', 'pointer:LEFT'],
  move: {
    left: ['keyboard:KeyA', 'keyboard:ArrowLeft', 'gamepad:LEFT_X-'],
    right: ['keyboard:KeyD', 'keyboard:ArrowRight', 'gamepad:LEFT_X+'],
  },
})
```

---

## Step 3: Traits

These traits say what a node is, so that the rules can find it. Most of them hold no data.

```ts
// src/traits.ts
import { defineTrait } from '@ineka/engine'

export const Paddle = defineTrait({}, { name: 'Paddle' })
export const Brick = defineTrait({}, { name: 'Brick' })
export const DeathZone = defineTrait({}, { name: 'DeathZone' })
/** The ball stays on the paddle until the player launches it. */
export const Ball = defineTrait({ isHeld: true }, { name: 'Ball' })
```

---

## Step 4: Nodes

A **prefab** is a model: we describe a node once, and spawn as many copies as we need.

The paddle is `kinematic`: it pushes the ball, and nothing pushes it.

```ts
// src/nodes/paddle.ts
import { Collider } from '@ineka/collision'
import { Name, Transform } from '@ineka/engine'
import { Body } from '@ineka/physics'
import { Shape } from '@ineka/pixi'
import { definePrefab } from '@ineka/scene'
import { Paddle } from '../traits'

export const PADDLE_WIDTH = 100

export const PaddlePrefab = definePrefab({
  traits: () => [
    Name({ value: 'Player Paddle' }),
    Transform(),
    Shape({ width: PADDLE_WIDTH, height: 20, cornerRadius: 4, color: '#ffffff' }),
    Collider({ width: PADDLE_WIDTH, height: 20 }),
    // Moved by the player, and not by what it hits.
    Body({ type: 'kinematic' }),
    Paddle(),
  ],
})
```

The ball is moved by the physics, and bounces without losing any speed.

```ts
// src/nodes/ball.ts
import { Collider } from '@ineka/collision'
import { Name, Transform } from '@ineka/engine'
import { Body } from '@ineka/physics'
import { Shape } from '@ineka/pixi'
import { definePrefab } from '@ineka/scene'
import { Ball } from '../traits'

export const BALL_RADIUS = 8

export const BallPrefab = definePrefab({
  traits: () => [
    Name({ value: 'Ball' }),
    Transform(),
    Shape({ kind: 'circle', width: BALL_RADIUS * 2, height: BALL_RADIUS * 2, color: '#ff3b30' }),
    Collider({ radius: BALL_RADIUS }),
    // It bounces without losing any speed.
    Body({ bounce: 1, friction: 0, lockRotation: true }),
    Ball(),
  ],
})
```

Bricks never move, so a shape and a `Collider` are enough. The last argument of `spawnPrefab` gives what is different in each copy.

```ts
// src/nodes/brick.ts
import type { Engine } from '@ineka/engine'
import { Collider } from '@ineka/collision'
import { Name, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'
import { definePrefab, spawnPrefab } from '@ineka/scene'
import { Brick } from '../traits'

const ROWS = 5
const COLUMNS = 10
const WIDTH = 60
const HEIGHT = 20
const GAP = 10

// Nothing moves it, so it needs no Body.
const BrickPrefab = definePrefab({
  traits: () => [
    Name({ value: 'Brick' }),
    Transform(),
    Shape({ width: WIDTH, height: HEIGHT, cornerRadius: 3, color: '#34c759' }),
    Collider({ width: WIDTH, height: HEIGHT }),
    Brick(),
  ],
})

export function createBricks(engine: Engine, screenWidth: number): void {
  const left = (screenWidth - COLUMNS * (WIDTH + GAP) + GAP + WIDTH) / 2
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++)
      spawnPrefab(engine, BrickPrefab, [Transform({ x: left + column * (WIDTH + GAP), y: 70 + row * (HEIGHT + GAP) })])
  }
}
```

The walls are around the screen. They have no `Shape`, so nothing is drawn. The one at the bottom is where the ball is lost.

```ts
// src/nodes/walls.ts
import type { Engine } from '@ineka/engine'
import { Collider } from '@ineka/collision'
import { Name, Transform } from '@ineka/engine'
import { definePrefab, spawnPrefab } from '@ineka/scene'
import { DeathZone } from '../traits'

const THICKNESS = 100

/** Around the screen, just out of sight. */
export function createWalls(engine: Engine, width: number, height: number): void {
  const horizontal = Collider({ width: width + 2 * THICKNESS, height: THICKNESS })
  const vertical = Collider({ width: THICKNESS, height })
  const Wall = definePrefab({ traits: () => [Transform()] })

  spawnPrefab(engine, Wall, [Name({ value: 'Top Wall' }), Transform({ x: width / 2, y: -THICKNESS / 2 }), horizontal])
  spawnPrefab(engine, Wall, [Name({ value: 'Left Wall' }), Transform({ x: -THICKNESS / 2, y: height / 2 }), vertical])
  spawnPrefab(engine, Wall, [Name({ value: 'Right Wall' }), Transform({ x: width + THICKNESS / 2, y: height / 2 }), vertical])
  spawnPrefab(engine, Wall, [Name({ value: 'Death Zone' }), Transform({ x: width / 2, y: height + THICKNESS }), horizontal, DeathZone()])
}
```

---

## Step 5: Systems

`defineSystem` calls our function for each node that has all the traits. We only set the speed of the paddle: the physics moves it.

```ts
// src/systems/paddle.ts
import type { SystemFunction } from '@ineka/engine'
import { getActionVector } from '@ineka/actions'
import { defineSystem, Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'
import { Gameplay } from '../actions'
import { PADDLE_WIDTH } from '../nodes/paddle'
import { Paddle } from '../traits'

const SPEED = 500

/** Sets the speed of the paddle. The physics moves it. */
export function paddleSystem(screenWidth: number): SystemFunction {
  return defineSystem([Transform, Velocity, Paddle], (engine, delta, id, transform, velocity) => {
    const x = transform.data.x[id]
    const target = x + getActionVector(engine, Gameplay.move).x * SPEED * delta
    // Never faster than what brings it to the edge of the screen.
    const reachable = Math.min(screenWidth - PADDLE_WIDTH / 2, Math.max(PADDLE_WIDTH / 2, target))
    velocity.data.x[id] = (reachable - x) / delta
  })
}
```

The ball waits on the paddle, then goes where the player aims. `forEachContactStarted` gives the pairs that have just touched.

```ts
// src/systems/ball.ts
import type { Engine, NodeId } from '@ineka/engine'
import { isActionPressed } from '@ineka/actions'
import { forEachContactStarted } from '@ineka/collision'
import { Transform } from '@ineka/engine'
import { Velocity } from '@ineka/physics'
import { Gameplay } from '../actions'
import { BALL_RADIUS } from '../nodes/ball'
import { PADDLE_WIDTH } from '../nodes/paddle'
import { Ball, Paddle } from '../traits'

const SPEED = 420
/** From straight up, at the ends of the paddle. */
const MAX_ANGLE = Math.PI / 3

/** Keeps the ball on the paddle until the player launches it. */
export function launchSystem(engine: Engine): void {
  const { data } = engine.get(Transform)
  const { isHeld } = engine.get(Ball).data
  const balls = engine.query(Transform, Velocity, Ball)
  const paddles = engine.query(Transform, Paddle)
  if (paddles.activeNodeCount === 0)
    return
  const paddle = paddles.activeNodes[0]

  for (let i = 0; i < balls.activeNodeCount; i++) {
    const ball = balls.activeNodes[i]
    if (!isHeld[ball])
      continue
    data.x[ball] = data.x[paddle]
    data.y[ball] = data.y[paddle] - 12 - BALL_RADIUS
    if (isActionPressed(engine, Gameplay.launch)) {
      isHeld[ball] = 0
      setDirection(engine, ball, Math.PI / 8)
    }
  }
}

/** The player aims with the part of the paddle that hits the ball. */
export function aimSystem(engine: Engine): void {
  const { data } = engine.get(Transform)
  forEachContactStarted(engine, Ball, Paddle, (ball, paddle) => {
    const offset = (data.x[ball] - data.x[paddle]) / (PADDLE_WIDTH / 2)
    setDirection(engine, ball, Math.max(-1, Math.min(1, offset)) * MAX_ANGLE)
  })
}

function setDirection(engine: Engine, ball: NodeId, angle: number): void {
  const { data } = engine.get(Velocity)
  data.x[ball] = Math.sin(angle) * SPEED
  data.y[ball] = -Math.cos(angle) * SPEED
}
```

---

## Step 6: The Scene

A scene holds a game from start to end. What `enter` creates is removed with the scene, nodes and systems, so playing again is one call to `restartScene`.

Look at the order of the systems. The paddle moves before the collisions are found. The rules come after the physics, because a ball has to bounce on a brick before the brick goes.

```ts
// src/scenes/level.ts
import type { Engine } from '@ineka/engine'
import { Camera, shakeCamera } from '@ineka/camera'
import { Collider, forEachContactStarted } from '@ineka/collision'
import { addCommand } from '@ineka/editor'
import { addChild, createNode, destroyNode, Name, removeTrait, Transform } from '@ineka/engine'
import { playSound } from '@ineka/howler'
import { Velocity } from '@ineka/physics'
import { Display, Text } from '@ineka/pixi'
import { defineScene, restartScene, spawnPrefab } from '@ineka/scene'
import { easeInBack, tween } from '@ineka/tween'
import { BallPrefab } from '../nodes/ball'
import { createBricks } from '../nodes/brick'
import { PaddlePrefab } from '../nodes/paddle'
import { createWalls } from '../nodes/walls'
import { aimSystem, launchSystem } from '../systems/ball'
import { paddleSystem } from '../systems/paddle'
import { Ball, Brick, DeathZone } from '../traits'

const WIDTH = 800
const HEIGHT = 600

/**
 * Everything created here goes away with the scene: its nodes, and its systems.
 * To play again is only to restart it.
 */
export const Level = defineScene({
  name: 'level',
  enter(engine: Engine) {
    let score = 0
    let lives = 3

    createWalls(engine, WIDTH, HEIGHT)
    createBricks(engine, WIDTH)
    spawnPrefab(engine, PaddlePrefab, [Transform({ x: WIDTH / 2, y: HEIGHT - 30 })])
    spawnPrefab(engine, BallPrefab)

    addChild(engine, engine.rootNode, createNode(engine, [Name({ value: 'Camera' }), Transform({ x: WIDTH / 2, y: HEIGHT / 2 }), Camera()]))
    const hud = createNode(engine, [
      Name({ value: 'Score' }),
      Transform({ x: 16, y: 12 }),
      Text({ size: 18, anchorX: 0, anchorY: 0 }),
      Display({ fixed: true }),
    ])
    addChild(engine, engine.rootNode, hud)
    const showScore = (): void => {
      engine.get(Text).data.text[hud] = `Score ${score}   Lives ${lives}   Space or click to launch`
    }
    showScore()

    // For us, in the editor: Ctrl+K, or the console. They are not in the released game.
    addCommand(engine, 'win', () => void restartScene(engine), { description: 'Win the level' })
    addCommand(engine, 'addLives', (count = 1) => {
      lives += count
      showScore()
    }, { description: 'Add lives' })
    addCommand(engine, 'setBallSpeed', (factor: number) => {
      const { data } = engine.get(Velocity)
      for (const ball of engine.query(Ball, Velocity).activeNodes.slice(0, engine.query(Ball, Velocity).activeNodeCount)) {
        data.x[ball] *= factor
        data.y[ball] *= factor
      }
    }, { description: 'Multiply the speed of the ball' })

    engine.addSystem('fixed-step', paddleSystem(WIDTH), { name: 'paddle', before: 'collision' })
    // Once the physics has moved the paddle, or the ball would be one step behind.
    engine.addSystem('fixed-step', launchSystem, { name: 'launch', after: 'physics' })
    // After the physics: a ball has to bounce on a brick before the brick goes.
    engine.addSystem('fixed-step', aimSystem, { name: 'aim', after: 'physics' })

    engine.addSystem('fixed-step', () => {
      forEachContactStarted(engine, Ball, Collider, () => playSound(engine, 'hit', { volume: 0.4 }))

      forEachContactStarted(engine, Ball, Brick, (_, brick) => {
        score += 10
        showScore()
        playSound(engine, 'break', { volume: 0.5 })
        // It no longer counts, but is still seen shrinking.
        removeTrait(engine, brick, Brick)
        removeTrait(engine, brick, Collider)
        tween(engine, brick, Transform, { scaleX: 0, scaleY: 0 }, {
          duration: 0.2,
          ease: easeInBack,
          onComplete: () => destroyNode(engine, brick),
        })
      })

      forEachContactStarted(engine, Ball, DeathZone, (ball) => {
        lives--
        showScore()
        playSound(engine, 'lose')
        shakeCamera(engine, { strength: 12, duration: 0.4 })
        const { data } = engine.get(Velocity)
        data.x[ball] = data.y[ball] = 0
        engine.get(Ball).data.isHeld[ball] = 1
        // It goes back to the paddle at once, without crossing the screen.
        launchSystem(engine)
        engine.snap(ball)
      })

      if (lives === 0 || engine.query(Brick).activeNodeCount === 0)
        void restartScene(engine)
    }, { name: 'rules', after: 'aim' })
  },
})
```

---

## What to try next

- Press **F2** to open the [editor](./editor): select the ball, change its speed, show the colliders.
- Press **Ctrl+K** to run a command, such as "Win the level", then [add your own](./editor#your-own-commands).
- Draw images with a [`Sprite`](./rendering) in place of a `Shape`.
- Describe levels as data, and load them with [`loadScene`](./scenes).
