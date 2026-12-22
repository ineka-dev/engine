import type { Engine } from '@ineka/engine'
import { addTrait, createNode, defineTrait, hasTrait, removeTrait, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'

const Enemy = defineTrait({ speed: 0 }, { name: 'Enemy' })
const Frozen = defineTrait({}, { name: 'Frozen' })

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  for (let i = 0; i < 12; i++) {
    createNode(engine, [
      Transform({ x: Math.random() * 640, y: 30 + i * 27 }),
      Shape({ width: 22, height: 22, cornerRadius: 4, color: '#f87171' }),
      Enemy({ speed: 60 + Math.random() * 120 }),
    ])
  }

  engine.addSystem('fixed-step', (engine, delta) => {
    const enemies = engine.query(Transform, Enemy)
    const [transform, enemy] = enemies.traits
    const isSpacePressed = isKeyPressed(engine, 'SPACE')

    for (let i = 0; i < enemies.activeNodeCount; i++) {
      const id = enemies.activeNodes[i]
      if (isSpacePressed && hasTrait(engine, id, Frozen))
        removeTrait(engine, id, Frozen)
      else if (isSpacePressed && Math.random() < 0.5)
        addTrait(engine, id, Frozen)

      const isFrozen = hasTrait(engine, id, Frozen)
      engine.get(Shape).data.color[id] = isFrozen ? '#4a90ff' : '#f87171'
      if (!isFrozen)
        transform.data.x[id] = (transform.data.x[id] + enemy.data.speed[id] * delta) % 640
    }
  }, { name: 'enemies' })
}
