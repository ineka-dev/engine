import type { Engine } from '@ineka/engine'
import { Collider, collisionPlugin } from '@ineka/collision'
import {
  createNode,
  defineSystem,
  defineTrait,
  destroyNode,
  Transform,
} from '@ineka/engine'
import { Body, physicsPlugin } from '@ineka/physics'
import { Shape } from '@ineka/pixi'

const BLUE = 1 << 1
const ORANGE = 1 << 2
const COLORS = { [BLUE]: '#4a90ff', [ORANGE]: '#ffb020' }

const Ball = defineTrait({}, { name: 'Ball' })

const removeSystem = defineSystem([Transform, Ball], (engine, delta, id, transform) => {
  if (transform.data.y[id] > 400)
    destroyNode(engine, id)
})

export function setup(engine: Engine): void {
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 700 }))

  // #region layers
  function createLedge(x: number, y: number, rotation: number, layer: number): void {
    createNode(engine, [
      Transform({ x, y, rotation }),
      Shape({ width: 260, height: 12, color: COLORS[layer] }),
      Collider({ width: 260, height: 12, layer }),
    ])
  }

  function createBall(x: number, layer: number): void {
    createNode(engine, [
      Transform({ x, y: -10 }),
      Shape({ kind: 'circle', width: 18, height: 18, color: COLORS[layer] }),
      Collider({ radius: 9, layer, mask: layer }), // Its own color, and nothing else
      Body({ bounce: 0.3 }),
      Ball(),
    ])
  }
  // #endregion layers

  createLedge(230, 110, 0.25, BLUE)
  createLedge(410, 170, -0.25, ORANGE)
  createLedge(430, 270, -0.25, BLUE)
  createLedge(210, 300, 0.25, ORANGE)

  let count = 0
  let wait = 0
  engine.addSystem('fixed-step', (engine, delta) => {
    wait -= delta
    if (wait > 0)
      return
    wait = 0.25
    createBall(260 + Math.random() * 120, count++ % 2 === 0 ? BLUE : ORANGE)
  }, { name: 'rain' })
  engine.addSystem('fixed-step', removeSystem, { name: 'remove', after: 'physics' })
}
