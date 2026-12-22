import type { Engine } from '@ineka/engine'
import { Collider, collisionPlugin } from '@ineka/collision'
// This site is a production build. In your game, write '@ineka/editor'.
import { addCommand } from '@ineka/editor/always'
import { createNode, defineSystem, defineTrait, destroyNode, Name, Transform } from '@ineka/engine'
import { Body, physicsPlugin } from '@ineka/physics'
import { Shape } from '@ineka/pixi'

const Ball = defineTrait({}, { name: 'Ball' })

// #region hints
const Tap = defineTrait({ perSecond: 3, wait: 0 }, {
  name: 'Tap',
  editor: {
    fields: {
      perSecond: { type: 'slider', min: 0, max: 20, step: 1 },
      wait: { readonly: true },
    },
  },
})
// #endregion hints

function spawnBall(engine: Engine, x: number, y: number): void {
  createNode(engine, [
    Name({ value: 'Ball' }),
    Ball(),
    Transform({ x: x + Math.random() * 8 - 4, y }),
    Shape({ kind: 'circle', width: 16, height: 16, color: '#ffb020' }),
    Collider({ radius: 8 }),
    Body({ bounce: 0.5, friction: 0.1 }),
  ])
}

const tapSystem = defineSystem([Transform, Tap], (engine, delta, id, transform, tap) => {
  const { perSecond, wait } = tap.data
  wait[id] += perSecond[id] * delta
  while (wait[id] >= 1) {
    wait[id]--
    spawnBall(engine, transform.data.x[id], transform.data.y[id] + 24)
  }
})

const fallSystem = defineSystem([Transform, Ball], (engine, delta, id, transform) => {
  if (transform.data.y[id] > 380)
    destroyNode(engine, id)
})

export function setup(engine: Engine): void {
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 600 }))

  createNode(engine, [
    Name({ value: 'Tap' }),
    Tap(),
    Transform({ x: 320, y: 20 }),
    Shape({ width: 40, height: 16, color: '#4a90ff' }),
  ])
  for (let i = 0; i < 27; i++) {
    const row = Math.floor(i / 9)
    createNode(engine, [
      Name({ value: 'Peg' }),
      Transform({ x: 80 + (i % 9) * 60 + (row % 2) * 30, y: 110 + row * 80 }),
      Shape({ kind: 'circle', width: 20, height: 20, color: '#9aa4b5' }),
      Collider({ radius: 10 }),
    ])
  }
  engine.addSystem('fixed-step', tapSystem, { name: 'tap', before: 'collision' })
  engine.addSystem('fixed-step', fallSystem, { name: 'fall', after: 'physics' })

  // #region commands
  addCommand(engine, 'spawnBalls', (count = 20) => {
    for (let i = 0; i < count; i++)
      spawnBall(engine, Math.random() * 640, -Math.random() * 100)
  })

  addCommand(engine, 'flipGravity', () => {
    engine.context.physics!.gravity.y *= -1
  }, { description: 'Turn gravity upside down' })
  // #endregion commands

  // #region layer
  engine.debugLayers.set('Heights', ({ engine, text }) => {
    const balls = engine.query(Transform, Ball)
    const { worldX, worldY } = balls.traits[0].data
    for (let i = 0; i < balls.activeNodeCount; i++) {
      const id = balls.activeNodes[i]
      text(worldX[id], worldY[id], `${Math.round(360 - worldY[id])} px`)
    }
  })
  // #endregion layer
}
