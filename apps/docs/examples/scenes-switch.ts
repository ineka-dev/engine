import type { Engine, NodeId } from '@ineka/engine'
import { createNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape, Text } from '@ineka/pixi'
import { defineScene, switchScene } from '@ineka/scene'

function createText(engine: Engine, y: number, text: string, size: number): NodeId {
  return createNode(engine, [
    Transform({ x: 320, y }),
    Text({ text, size, color: '#ffb020' }),
  ])
}

const gameOver = defineScene({
  name: 'game over',
  enter(engine, { score }: { score: number }) {
    createText(engine, 140, `${score} hits in 5 seconds`, 40)
    createText(engine, 220, 'Enter for the menu', 20)
    engine.addSystem('step', () => {
      if (isKeyPressed(engine, 'ENTER'))
        openMenu(engine)
    }, { name: 'game over' })
  },
})

const level = defineScene({
  name: 'level',
  enter(engine) {
    const bar = createNode(engine, [
      Transform({ x: 320, y: 40 }),
      Shape({ width: 600, height: 12, color: '#4ade80' }),
    ])
    const label = createText(engine, 190, 'Space!', 80)
    let score = 0
    let left = 5
    engine.addSystem('fixed-step', (engine, delta) => {
      left -= delta
      engine.get(Transform).data.scaleX[bar] = Math.max(0, left / 5)
      if (isKeyPressed(engine, 'SPACE'))
        engine.get(Text).data.text[label] = String(++score)
      if (left <= 0)
        void switchScene(engine, gameOver, { score })
    }, { name: 'level' })
  },
})

const menu = defineScene({
  name: 'menu',
  enter(engine) {
    createText(engine, 140, 'Button masher', 48)
    createText(engine, 220, 'Enter to start', 20)
    engine.addSystem('step', () => {
      if (isKeyPressed(engine, 'ENTER'))
        void switchScene(engine, level)
    }, { name: 'menu' })
  },
})

function openMenu(engine: Engine): void {
  void switchScene(engine, menu)
}

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  openMenu(engine)
}
