import type { Engine, NodeId } from '@ineka/engine'
import {
  actionsPlugin,
  defineActions,
  getBindings,
  isActionPressed,
  setBindings,
  waitForControl,
} from '@ineka/actions'
import { createNode, Transform } from '@ineka/engine'
import { keyboardPlugin } from '@ineka/keyboard'
import { Shape, Text } from '@ineka/pixi'
import { isNodeClicked, pointerPlugin } from '@ineka/pointer'

const Gameplay = defineActions('gameplay', { jump: ['keyboard:Space'] })
const GROUND = 280

function createBox(engine: Engine, y: number, width: number, height: number): NodeId {
  return createNode(engine, [
    Transform({ x: 320, y }),
    Shape({ width, height, color: '#7d808640' }),
  ])
}

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  engine.use(pointerPlugin())
  engine.use(actionsPlugin([Gameplay]))

  createBox(engine, 330, 640, 60)
  const player = createBox(engine, GROUND, 40, 40)
  engine.get(Shape).data.color[player] = '#f2ae1c'
  engine.get(Shape).data.cornerRadius[player] = 8
  const button = createBox(engine, 50, 220, 40)
  engine.get(Shape).data.color[button] = '#2b90ff'
  engine.get(Shape).data.cornerRadius[button] = 10
  const label = createNode(engine, [
    Transform({ x: 320, y: 50 }),
    Text({ text: 'Jump: Space', size: 16, font: 'Inter, sans-serif', color: '#ffffff' }),
  ])

  // #region rebind
  let isChoosing = false
  async function chooseJump(): Promise<void> {
    const { text } = engine.get(Text).data
    isChoosing = true
    text[label] = 'Press a key, or Escape'
    const control = await waitForControl(engine, { devices: ['keyboard'] })
    if (control)
      setBindings(engine, Gameplay.jump, [control])
    text[label] = `Jump: ${getBindings(engine, Gameplay.jump)[0].split(':')[1]}`
    isChoosing = false
  }

  engine.addSystem('step', () => {
    if (isNodeClicked(engine, button) && !isChoosing)
      void chooseJump()
  }, { name: 'change the key' })
  // #endregion rebind

  let speedY = 0
  engine.addSystem('fixed-step', (engine, delta) => {
    const { y } = engine.get(Transform).data
    if (y[player] === GROUND)
      speedY = isActionPressed(engine, Gameplay.jump) ? -600 : 0
    speedY += 1600 * delta
    y[player] = Math.min(GROUND, y[player] + speedY * delta)
  }, { name: 'player' })
}
