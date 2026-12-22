import type { Engine, NodeId } from '@ineka/engine'
import { Collider, collisionPlugin, forEachContact } from '@ineka/collision'
import { addChild, createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { physicsPlugin, Velocity } from '@ineka/physics'
import { Display, Shape } from '@ineka/pixi'

const Player = defineTrait({ speed: 220 }, { name: 'Player' })
const Saw = defineTrait({ damage: 20 }, { name: 'Saw' })

// #region health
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

const healthSystem = defineSystem([Health, Display], (engine, delta, id, health, display) => {
  const { safeTime } = health.data
  safeTime[id] = Math.max(0, safeTime[id] - delta)
  // Blink ten times per second for as long as it is safe.
  display.data.alpha[id] = safeTime[id] > 0 && Math.floor(safeTime[id] * 20) % 2 ? 0.3 : 1
})
// #endregion health

// #region bar
const HealthBar = defineTrait({ width: 40 }, { name: 'HealthBar', requires: [Transform, Shape] })

const barSystem = defineSystem([HealthBar, Shape], (engine, delta, id, bar, shape) => {
  const owner = engine.graph.parent[id]
  const { value, max } = engine.get(Health).data
  shape.data.width[id] = bar.data.width[id] * value[owner] / max[owner]
  shape.data.color[id] = value[owner] > 40 ? '#4ade80' : '#f87171'
})
// #endregion bar

const playerSystem = defineSystem([Player, Transform], (engine, delta, id, player, transform) => {
  const distance = player.data.speed[id] * delta
  transform.data.x[id] += (Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))) * distance
  transform.data.y[id] += (Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP'))) * distance
})

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin())
  engine.use(physicsPlugin({ gravity: 0 }))

  const player = createNode(engine, [
    Player(),
    Health(),
    Display({ z: 1 }),
    Transform({ x: 100, y: 180 }),
    Shape({ kind: 'circle', width: 32, height: 32, color: '#ffb020' }),
    Collider({ radius: 16 }),
  ])
  const bar = createNode(engine, [
    Transform({ x: -20, y: -30 }),
    Shape({ width: 40, height: 6, cornerRadius: 3, anchorX: 0 }),
    HealthBar(),
  ])
  addChild(engine, engine.rootNode, player)
  addChild(engine, player, bar)

  for (const [x, speed] of [[260, 3], [440, -4]]) {
    createNode(engine, [
      Saw(),
      Transform({ x, y: 180 }),
      Shape({ width: 90, height: 90, color: '#f87171' }),
      Collider({ width: 90, height: 90, isSensor: true }),
      Velocity({ angular: speed }),
    ])
  }

  // #region rules
  engine.addSystem('fixed-step', (engine) => {
    forEachContact(engine, Player, Saw, (player, saw) => {
      hurt(engine, player, engine.get(Saw).data.damage[saw])
      const { value } = engine.get(Health).data
      if (value[player] === 0) {
        value[player] = 100
        engine.get(Transform).data.x[player] = 60
        engine.snap(player)
      }
    })
  }, { name: 'rules', after: 'physics' })
  // #endregion rules
  engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
  engine.addSystem('step', healthSystem, { name: 'health' })
  engine.addSystem('step', barSystem, { name: 'health-bars' })
}
