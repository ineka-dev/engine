import type { Engine } from '@ineka/engine'
import { addChild, createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

// #region ship
const Ship = defineTrait({ speedX: 0, speedY: 0, thrust: 420, turn: 3.6 }, { name: 'Ship' })

const shipSystem = defineSystem([Ship, Transform], (engine, delta, id, ship, transform) => {
  const { speedX, speedY, thrust, turn } = ship.data
  const { x, y, rotation } = transform.data
  if (isKeyDown(engine, 'LEFT'))
    rotation[id] -= turn[id] * delta
  if (isKeyDown(engine, 'RIGHT'))
    rotation[id] += turn[id] * delta
  if (isKeyDown(engine, 'UP')) {
    speedX[id] += Math.cos(rotation[id]) * thrust[id] * delta
    speedY[id] += Math.sin(rotation[id]) * thrust[id] * delta
  }

  // Half of the speed is lost each second.
  const drag = 0.5 ** delta
  speedX[id] *= drag
  speedY[id] *= drag
  x[id] = (x[id] + speedX[id] * delta + 640) % 640
  y[id] = (y[id] + speedY[id] * delta + 360) % 360
})
// #endregion ship

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))

  const ship = createNode(engine, [
    Ship(),
    Transform({ x: 320, y: 180, rotation: -Math.PI / 2 }),
    Shape({ width: 34, height: 16, cornerRadius: 8, color: '#d5dbe6' }),
  ])
  const wings = createNode(engine, [Transform({ x: -9 }), Shape({ width: 10, height: 34, cornerRadius: 4, color: '#4a90ff' })])
  addChild(engine, engine.rootNode, ship)
  addChild(engine, ship, wings)
  engine.addSystem('fixed-step', shipSystem, { name: 'ship' })
}
