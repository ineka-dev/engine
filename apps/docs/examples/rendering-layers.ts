import type { Engine } from '@ineka/engine'
import { addChild, createNode, defineSystem, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Display, Shape } from '@ineka/pixi'

const SPEED = 200

function createTree(engine: Engine, x: number, y: number): void {
  const trunk = createNode(engine, [
    Transform({ x, y }),
    Shape({ width: 18, height: 50, anchorY: 1, color: '#a8672f' }),
    Display(),
  ])
  const leaves = createNode(engine, [
    Transform({ y: -80 }),
    Shape({ kind: 'circle', width: 90, height: 90, color: '#4ade80' }),
  ])
  addChild(engine, engine.rootNode, trunk)
  addChild(engine, trunk, leaves)
}

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  for (const [x, y] of [[120, 170], [250, 330], [330, 200], [430, 280], [540, 180]])
    createTree(engine, x, y)

  const player = createNode(engine, [
    Transform({ x: 320, y: 270 }),
    Shape({ width: 34, height: 60, cornerRadius: 12, anchorY: 1, color: '#ffb020' }),
    Display(),
  ])
  engine.addSystem('fixed-step', (engine, delta) => {
    const { x, y } = engine.get(Transform).data
    const moveX = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
    const moveY = Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP'))
    x[player] += moveX * SPEED * delta
    y[player] += moveY * SPEED * delta
  }, { name: 'move' })

  // #region depth
  // What is lower on the screen is closer, so it is drawn over the rest.
  const depthSystem = defineSystem([Transform, Display], (engine, delta, id, transform) => {
    engine.get(Display).data.z[id] = transform.data.y[id]
  })
  engine.addSystem('step', depthSystem, { name: 'depth' })
  // #endregion depth
}
