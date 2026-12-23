import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Display, Shape } from '@ineka/pixi'

const SIZE = 20
const Player = defineTrait({ speed: 260 }, { name: 'Player' })
const Enemy = defineTrait({ speed: 100 }, { name: 'Enemy' })

const playerSystem = defineSystem([Transform, Player], (engine, delta, id, transform, player) => {
  const { x, y } = transform.data
  const distance = player.data.speed[id] * delta
  x[id] += (Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))) * distance
  y[id] += (Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP'))) * distance
  x[id] = Math.max(SIZE, Math.min(640 - SIZE, x[id]))
  y[id] = Math.max(SIZE, Math.min(360 - SIZE, y[id]))
})

function chaseSystem(engine: Engine, delta: number): void {
  const player = engine.query(Transform, Player).activeNodes[0]
  const enemies = engine.query(Transform, Enemy)
  const [{ data: { x, y } }, { data: { speed } }] = enemies.traits
  for (let i = 0; i < enemies.activeNodeCount; i++) {
    const id = enemies.activeNodes[i]
    const angle = Math.atan2(y[player] - y[id], x[player] - x[id])
    x[id] += Math.cos(angle) * speed[id] * delta
    y[id] += Math.sin(angle) * speed[id] * delta
  }
}

// #region spread
/** Two enemies that overlap each move back by half of the overlap. */
function spreadSystem(engine: Engine): void {
  const { activeNodes, activeNodeCount } = engine.query(Transform, Enemy)
  const { x, y } = engine.get(Transform).data
  for (let i = 0; i < activeNodeCount; i++) {
    const a = activeNodes[i]
    // From i + 1: each pair comes up once.
    for (let j = i + 1; j < activeNodeCount; j++) {
      const b = activeNodes[j]
      const distance = Math.hypot(x[b] - x[a], y[b] - y[a])
      if (distance === 0 || distance >= SIZE)
        continue
      const push = (SIZE - distance) / 2 / distance
      const [pushX, pushY] = [(x[b] - x[a]) * push, (y[b] - y[a]) * push]
      x[a] -= pushX
      y[a] -= pushY
      x[b] += pushX
      y[b] += pushY
    }
  }
}
// #endregion spread

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))

  const circle = { kind: 'circle', width: SIZE, height: SIZE, outlineWidth: 2, outlineColor: '#1c1f2b' } as const
  createNode(engine, [
    Player(),
    Transform({ x: 320, y: 180 }),
    Shape({ ...circle, color: '#f3f0e8' }),
    Display({ z: 1 }),
  ])
  for (let i = 0; i < 90; i++) {
    const position = { x: Math.random() * 640, y: i % 2 ? -30 : 390 }
    const speed = 60 + Math.random() * 80
    createNode(engine, [Enemy({ speed }), Transform(position), Shape({ ...circle, color: '#ff6f61' })])
  }

  engine.addSystem('fixed-step', playerSystem, { name: 'player' })
  engine.addSystem('fixed-step', chaseSystem, { name: 'chase', after: 'player' })
  engine.addSystem('fixed-step', spreadSystem, { name: 'spread', after: 'chase' })
}
