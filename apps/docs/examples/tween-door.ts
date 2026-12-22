import type { Engine } from '@ineka/engine'
import { createNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'
import { easeOutBounce, tween } from '@ineka/tween'

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))

  createNode(engine, [Transform({ x: 320, y: 320 }), Shape({ width: 640, height: 80, color: '#2b3445' })])
  const door = createNode(engine, [Transform({ x: 320, y: 210 }), Shape({ width: 90, height: 140, color: '#ffb020' })])

  let isOpen = false
  engine.addSystem('step', () => {
    if (!isKeyPressed(engine, 'SPACE'))
      return
    isOpen = !isOpen
    tween(engine, door, Transform, { y: isOpen ? 80 : 210 }, { duration: 0.6, ease: easeOutBounce })
  }, { name: 'door' })
}
