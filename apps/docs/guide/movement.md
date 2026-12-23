---
description: "Four ways to move a player: eight directions, a ship, go to the pointer, one tile at a time"
---

# Move a player

Pick the movement that fits your game and copy its system.

| Your game | Use |
| --- | --- |
| Seen from above: adventure, twin-stick, farming | [Eight directions](#eight-directions) |
| Space, cars, boats | [Turn and accelerate](#turn-and-accelerate) |
| Strategy, point and click, phones | [Go to the pointer](#go-to-the-pointer) |
| Puzzle, roguelike | [One tile at a time](#one-tile-at-a-time) |
| Seen from the side, with jumps | [Platformer player](./platformer) |

## Eight directions

<Example name="collision" code="false" keys="Arrows move. Slide along the walls" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

```ts
const Player = defineTrait({ speed: 260 }, { name: 'Player' })

const playerSystem = defineSystem([Player], (engine, delta, id, player) => {
  const { x, y } = getActionVector(engine, Gameplay.move)
  const distance = player.data.speed[id] * delta
  moveAndSlide(engine, id, x * distance, y * distance)
})

engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
```

`getActionVector` reads the keys and the stick, and a diagonal has the same speed as a straight line. If you add up the keys yourself, the player goes 41% faster in diagonal. To define `Gameplay.move`, see [Actions](./input#actions).

`moveAndSlide` stops at the walls and slides along them. The player needs a [`Collider`](./collision).

This player starts and stops at once. To give it weight, keep a speed in the trait, and bring it closer to the one you want at each step:

```ts
speedX[id] += (x * speed[id] - speedX[id]) * (1 - 0.0001 ** delta)
```

A number closer to 0 than `0.0001` reacts faster. With `0.05`, the player walks on ice.

::: details Why the speed uses a power of delta
A constant, as in `speed += (wanted - speed) * 0.1`, takes a tenth of the way at each call. The result then depends on the number of calls. `speed *= 0.99` has the same problem: after one second, 55% is left with 60 calls, and 24% with 144.

With the power, `0.0001` is the part of the way that is left after one second, and `0.0001 ** delta` the part that is left after `delta` seconds. Two short steps give the same result as a long one, because `r ** a * r ** b` is `r ** (a + b)`.

A half-life is easier to choose: `1 - 0.5 ** (delta / 0.08)` goes half of the way in 0.08 seconds. The `smoothing` of the [camera](./camera) works this way.

A `fixed-step` system always receives the same `delta`, so a constant would look right there. It breaks when you change `engine.time.targetFramerate`, or move the system to `step`.
:::

## Turn and accelerate

```ts
const THRUST = 420
const TURN = 3.6
const Ship = defineTrait({ speedX: 0, speedY: 0 }, { name: 'Ship' })

const shipSystem = defineSystem([Ship, Transform], (engine, delta, id, ship, transform) => {
  const { speedX, speedY } = ship.data
  const { x, y, rotation } = transform.data
  if (isKeyDown(engine, 'LEFT'))
    rotation[id] -= TURN * delta
  if (isKeyDown(engine, 'RIGHT'))
    rotation[id] += TURN * delta
  if (isKeyDown(engine, 'UP')) {
    speedX[id] += Math.cos(rotation[id]) * THRUST * delta
    speedY[id] += Math.sin(rotation[id]) * THRUST * delta
  }

  // Half of the speed is lost each second.
  speedX[id] *= 0.5 ** delta
  speedY[id] *= 0.5 ** delta
  x[id] += speedX[id] * delta
  y[id] += speedY[id] * delta
})
```

The ship keeps its speed when it turns. To stop, the player turns around and accelerates the other way. The loss of speed also sets a limit, here about 600 pixels per second: `THRUST / -Math.log(0.5)`.

For a car, get rid of the slide: keep one `speed` and move along `rotation`.

If the ship leaves the view on one side and comes back on the other, call `engine.snap(ship)` after you write the new position. Without it, the engine draws the way between the two places for one step.

## Go to the pointer

```ts
const Walker = defineTrait({ targetX: 320, targetY: 180, speed: 260 }, { name: 'Walker' })

const walkerSystem = defineSystem([Walker, Transform], (engine, delta, id, walker, transform) => {
  const { targetX, targetY, speed } = walker.data
  const { x, y } = transform.data
  const pointer = getPointer(engine)
  if (pointer && isPointerDown(engine)) {
    targetX[id] = pointer.world.x
    targetY[id] = pointer.world.y
  }

  const [toX, toY] = [targetX[id] - x[id], targetY[id] - y[id]]
  // The last step stops on the target, and does not go past it.
  const part = Math.min(1, speed[id] * delta / (Math.hypot(toX, toY) || 1))
  x[id] += toX * part
  y[id] += toY * part
})
```

`pointer.world` is a position in the world, so this works with a camera. The same code reads a mouse and a finger.

The walker goes straight, through walls. Replace the last two lines with `moveAndSlide` to stop at them. To walk around a wall you need path finding, which Ineka does not have: a package such as [`pathfinding`](https://www.npmjs.com/package/pathfinding) works on a grid.

## One tile at a time

```ts
const GridPlayer = defineTrait({ column: 1, row: 1, wait: 0 }, { name: 'GridPlayer' })

const gridSystem = defineSystem([GridPlayer], (engine, delta, id, player) => {
  const { column, row, wait } = player.data
  wait[id] -= delta
  const right = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
  const down = right === 0 ? Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP')) : 0
  const isMoving = right !== 0 || down !== 0
  if (wait[id] > 0 || !isMoving || MAP[row[id] + down][column[id] + right] === '#')
    return

  column[id] += right
  row[id] += down
  wait[id] = 0.13
  const to = { x: column[id] * TILE, y: row[id] * TILE }
  tween(engine, id, Transform, to, { duration: 0.13, ease: easeOutQuad })
})
```

`MAP` is a list of strings, one for each row. The game thinks in columns and rows, and the tween is only for the eye. You look up the map before you move, so you need no collision package.

Keep the wait short. At 0.13 seconds for each tile, the player feels fast. Above 0.2, it feels slow.

## Then follow the player

Add a [camera](./camera) if your world is bigger than the screen:

```ts
engine.use(cameraPlugin())
createNode(engine, [Camera({ target: getNodeRef(engine, player), smoothing: 0.1 })])
```
