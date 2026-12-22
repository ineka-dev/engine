import type { Engine } from '@ineka/engine'
import { addChild, createNode, Transform } from '@ineka/engine'
import { Shape, Text } from '@ineka/pixi'

export function setup(engine: Engine): void {
  // One node draws the head, and the text in the middle of it.
  const head = createNode(engine, [
    Transform({ x: 320, y: 180 }),
    Shape({ width: 200, height: 130, cornerRadius: 28, color: '#4a90ff' }),
    Text({ text: 'HELLO', size: 28 }),
  ])
  addChild(engine, engine.rootNode, head)

  const eyes = [-45, 45].map((x) => {
    const eye = createNode(engine, [
      Transform({ x, y: -34 }),
      Shape({ kind: 'circle', width: 30, height: 30, color: '#10141c' }),
    ])
    addChild(engine, head, eye)
    return eye
  })

  // Change the data, and the drawing follows.
  let time = 0
  engine.addSystem('step', (engine, delta) => {
    time += delta
    const isBlinking = time % 2 > 1.85
    for (const eye of eyes)
      engine.get(Shape).data.height[eye] = isBlinking ? 4 : 30
    engine.get(Text).data.text[head] = isBlinking ? 'BLINK' : 'HELLO'
    engine.get(Transform).data.rotation[head] = Math.sin(time * 2) * 0.1
  }, { name: 'robot' })
}
