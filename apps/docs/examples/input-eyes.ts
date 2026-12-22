import type { Engine, NodeId } from '@ineka/engine'
import { addChild, createNode, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'
import { getPointer, isNodeClicked, isPointerOver, pointerPlugin } from '@ineka/pointer'
import { tween } from '@ineka/tween'

function wink(engine: Engine, eye: NodeId): void {
  const options = { duration: 0.12, repeat: 1, yoyo: true }
  tween(engine, eye, Transform, { scaleY: 0.1 }, options)
}

export function setup(engine: Engine): void {
  engine.use(pointerPlugin())

  const eyes = Array.from({ length: 15 }, (_, i) => {
    const eye = createNode(engine, [
      Transform({ x: 80 + (i % 5) * 120, y: 70 + Math.floor(i / 5) * 110 }),
      Shape({ kind: 'circle', width: 80, height: 80, color: '#d5dbe6' }),
    ])
    const pupil = createNode(engine, [
      Transform(),
      Shape({ kind: 'circle', width: 30, height: 30, color: '#10141c' }),
    ])
    addChild(engine, eye, pupil)
    return { eye, pupil }
  })

  // #region eyes
  engine.addSystem('step', (engine) => {
    const pointer = getPointer(engine)
    if (!pointer)
      return // Nothing is over the game

    const { x, y } = engine.get(Transform).data
    const { color } = engine.get(Shape).data
    for (const { eye, pupil } of eyes) {
      const angle = Math.atan2(pointer.world.y - y[eye], pointer.world.x - x[eye])
      x[pupil] = Math.cos(angle) * 20
      y[pupil] = Math.sin(angle) * 20
      color[eye] = isPointerOver(engine, eye) ? '#ffb020' : '#d5dbe6'
      if (isNodeClicked(engine, eye))
        wink(engine, eye)
    }
  }, { name: 'eyes' })
  // #endregion eyes
}
