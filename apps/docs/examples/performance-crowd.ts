import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape, Text } from '@ineka/pixi'

const Bouncing = defineTrait({ x: 0, y: 0 }, { name: 'Bouncing' })

const bounceSystem = defineSystem([Transform, Bouncing], (engine, delta, id, transform, speed) => {
  const { x, y } = transform.data
  x[id] += speed.data.x[id] * delta
  y[id] += speed.data.y[id] * delta
  if (x[id] < 0 || x[id] > 640)
    speed.data.x[id] *= -1
  if (y[id] < 0 || y[id] > 360)
    speed.data.y[id] *= -1
})

function addNodes(engine: Engine, count: number): void {
  for (let i = 0; i < count; i++) {
    createNode(engine, [
      Transform({ x: Math.random() * 640, y: Math.random() * 360 }),
      Shape({ width: 6, height: 6, color: '#4a90ff' }),
      Bouncing({ x: Math.random() * 200 - 100, y: Math.random() * 200 - 100 }),
    ])
  }
}

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  addNodes(engine, 500)
  const label = createNode(engine, [Transform({ x: 16, y: 20 }), Text({ size: 16, anchorX: 0 })])

  engine.addSystem('fixed-step', bounceSystem, { name: 'bounce' })
  engine.addSystem('step', () => {
    if (isKeyPressed(engine, 'SPACE'))
      addNodes(engine, 500)
    const count = engine.query(Bouncing).activeNodeCount
    engine.get(Text).data.text[label] = `${count} nodes, ${Math.round(engine.time.framerate)} fps`
  }, { name: 'label' })
}
