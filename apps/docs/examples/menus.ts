import type { Engine, NodeId } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Display, Shape, Text } from '@ineka/pixi'
import { isNodeClicked, isPointerOver, pointerPlugin } from '@ineka/pointer'
import { defineScene, switchScene } from '@ineka/scene'

// #region button
const Button = defineTrait({ onClick: (() => {}) as () => void }, { name: 'Button', transient: true })

function createButton(engine: Engine, y: number, text: string, onClick: () => void): NodeId {
  return createNode(engine, [
    Button({ onClick }),
    Transform({ x: 320, y }),
    Shape({ width: 180, height: 44, cornerRadius: 10, color: '#4a90ff' }),
    Text({ text, size: 18 }),
    Display({ z: 10 }),
  ])
}

const buttonSystem = defineSystem([Button, Display], (engine, delta, id, button, display) => {
  display.data.alpha[id] = isPointerOver(engine, id) ? 0.8 : 1
  if (isNodeClicked(engine, id))
    button.data.onClick[id]()
})
// #endregion button

const Spin = defineTrait({ speed: 2 }, { name: 'Spin' })

const Game = defineScene({
  name: 'game',
  enter(engine) {
    engine.resume()
    createNode(engine, [Transform({ x: 320, y: 180 }), Shape({ width: 90, height: 90, color: '#ffb020' }), Spin()])
    createNode(engine, [Transform({ x: 320, y: 330 }), Text({ text: 'Escape to pause', size: 14, color: '#9aa4b5' })])
    engine.addSystem('step', defineSystem([Transform, Spin], (engine, delta, id, transform, spin) => {
      transform.data.rotation[id] += spin.data.speed[id] * delta
    }), { name: 'spin' })

    // #region pause
    let menu: NodeId[] = []
    const togglePause = (): void => {
      if (engine.isPaused) {
        engine.resume()
        menu.forEach(node => destroyNode(engine, node))
        menu = []
        return
      }
      engine.pause()
      menu = [
        createNode(engine, [Transform({ x: 320, y: 180 }), Shape({ width: 640, height: 360, color: '#10141c' }), Display({ z: 9, alpha: 0.8 })]),
        createButton(engine, 150, 'Continue', togglePause),
        createButton(engine, 210, 'Quit', () => openTitle(engine)),
      ]
    }

    engine.addSystem('input', () => {
      if (isKeyPressed(engine, 'ESCAPE'))
        togglePause()
    }, { name: 'pause', after: 'keyboard' })
    // #endregion pause
  },
})

// #region scenes
const Title = defineScene({
  name: 'title',
  enter(engine) {
    createNode(engine, [Transform({ x: 320, y: 120 }), Text({ text: 'SQUARE QUEST', size: 40 })])
    createButton(engine, 220, 'Play', () => void switchScene(engine, Game))
  },
})

function openTitle(engine: Engine): void {
  void switchScene(engine, Title)
}
// #endregion scenes

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(pointerPlugin())
  // In the input phase, which also runs while the game is paused.
  engine.addSystem('input', buttonSystem, { name: 'buttons', after: 'pointer' })
  openTitle(engine)
}
