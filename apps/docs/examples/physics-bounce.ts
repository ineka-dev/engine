import type { Engine, NodeId } from '@ineka/engine'
import { Collider, collisionPlugin } from '@ineka/collision'
import { createNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'
import { Shape, Text } from '@ineka/pixi'

function createBall(engine: Engine, x: number, bounce: number): NodeId {
  createNode(engine, [
    Transform({ x, y: 330 }),
    Text({ text: `bounce: ${bounce}`, size: 15, color: '#9aa4b5' }),
  ])
  return createNode(engine, [
    Transform({ x, y: 50 }),
    Shape({ kind: 'circle', width: 40, height: 40, color: '#4a90ff' }),
    Collider({ radius: 20 }),
    Body({ bounce }),
  ])
}

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 900 }))

  createNode(engine, [
    Transform({ x: 320, y: 330 }),
    Shape({ width: 640, height: 60, color: '#2b3445' }),
    Collider({ width: 640, height: 60 }),
  ])
  const balls = [0, 0.25, 0.5, 0.75, 1].map((bounce, i) => {
    return createBall(engine, 80 + i * 120, bounce)
  })

  engine.addSystem('fixed-step', () => {
    if (!isKeyPressed(engine, 'SPACE'))
      return
    // #region again
    for (const ball of balls) {
      engine.get(Transform).data.y[ball] = 50
      engine.get(Velocity).data.y[ball] = 0
      engine.snap(ball)
    }
    // #endregion again
  }, { name: 'drop again', before: 'collision' })
}
