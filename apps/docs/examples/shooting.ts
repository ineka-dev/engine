import type { Engine } from '@ineka/engine'
import { Collider, collisionPlugin, forEachContactStarted } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { physicsPlugin, Velocity } from '@ineka/physics'
import { Shape } from '@ineka/pixi'

const Player = defineTrait({ speed: 260 }, { name: 'Player' })
const Enemy = defineTrait({}, { name: 'Enemy' })
const Bullet = defineTrait({}, { name: 'Bullet' })

const playerSystem = defineSystem([Player, Transform], (engine, delta, id, player, transform) => {
  const { y } = transform.data
  const direction = Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP'))
  y[id] = Math.max(20, Math.min(340, y[id] + direction * player.data.speed[id] * delta))
})

// #region gun
const Gun = defineTrait({ cooldown: 0.15, timer: 0 }, { name: 'Gun' })

const gunSystem = defineSystem([Gun, Transform], (engine, delta, id, gun, transform) => {
  const { cooldown, timer } = gun.data
  timer[id] -= delta
  if (timer[id] > 0 || !isKeyDown(engine, 'SPACE'))
    return

  timer[id] = cooldown[id]
  createNode(engine, [
    Bullet(),
    Transform({ x: transform.data.x[id] + 26, y: transform.data.y[id] }),
    Shape({ width: 14, height: 5, cornerRadius: 2, color: '#f5a524' }),
    Collider({ width: 14, height: 5, isSensor: true }),
    Velocity({ x: 640 }),
  ])
})
// #endregion gun

// #region spawner
const Spawner = defineTrait({ every: 0.6, timer: 0 }, { name: 'Spawner' })

const spawnSystem = defineSystem([Spawner], (engine, delta, id, spawner) => {
  const { every, timer } = spawner.data
  timer[id] -= delta
  if (timer[id] > 0)
    return

  timer[id] = every[id]
  createNode(engine, [
    Enemy(),
    Transform({ x: 660, y: 30 + Math.random() * 300 }),
    Shape({ width: 28, height: 28, cornerRadius: 6, color: '#e5484d' }),
    Collider({ width: 28, height: 28, isSensor: true }),
    Velocity({ x: -90 - Math.random() * 80 }),
  ])
})
// #endregion spawner

// #region rules
function rulesSystem(engine: Engine): void {
  forEachContactStarted(engine, Bullet, Enemy, (bullet, enemy) => {
    destroyNode(engine, bullet)
    destroyNode(engine, enemy)
  })
}

/** Nobody sees what is far out of the view. */
const cleanSystem = defineSystem([Transform, Velocity], (engine, delta, id, transform) => {
  if (transform.data.x[id] < -50 || transform.data.x[id] > 700)
    destroyNode(engine, id)
})
// #endregion rules

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin())
  engine.use(physicsPlugin({ gravity: 0 }))

  createNode(engine, [
    Player(),
    Gun(),
    Transform({ x: 50, y: 180 }),
    Shape({ width: 40, height: 22, cornerRadius: 8, color: '#2b2f36' }),
  ])
  createNode(engine, [Spawner()])

  engine.addSystem('fixed-step', playerSystem, { name: 'player', before: 'collision' })
  engine.addSystem('fixed-step', gunSystem, { name: 'guns', before: 'collision' })
  engine.addSystem('fixed-step', spawnSystem, { name: 'spawner', before: 'collision' })
  engine.addSystem('fixed-step', rulesSystem, { name: 'rules', after: 'physics' })
  engine.addSystem('fixed-step', cleanSystem, { name: 'clean', after: 'rules' })
}
