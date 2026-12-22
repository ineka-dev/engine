import type { Engine } from '@ineka/engine'
import { Collider, collisionPlugin, raycast } from '@ineka/collision'
import { createNode, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'
import { getPointer, pointerPlugin } from '@ineka/pointer'

const RAYS = 120
const REACH = 700
const WALLS = [[140, 100], [320, 270], [500, 110], [560, 290], [110, 280]]

export function setup(engine: Engine): void {
  engine.use(pointerPlugin()).use(collisionPlugin())

  const rays = Array.from({ length: RAYS }, (_, i) => createNode(engine, [
    Transform({ rotation: i / RAYS * Math.PI * 2 }),
    Shape({ width: 1, height: 2, anchorX: 0, color: '#ffb020' }),
  ]))
  const walls = WALLS.map(([x, y]) => createNode(engine, [
    Transform({ x, y }),
    Shape({ width: 80, height: 40, color: '#4a90ff' }),
    Collider({ width: 80, height: 40 }),
  ]))

  let lamp = { x: 320, y: 150 }
  engine.addSystem('fixed-step', (engine, delta) => {
    const { x, y, rotation, scaleX } = engine.get(Transform).data
    for (const wall of walls)
      rotation[wall] += 0.4 * delta
    lamp = getPointer(engine)?.world ?? lamp

    // #region rays
    for (const ray of rays) {
      const toX = lamp.x + Math.cos(rotation[ray]) * REACH
      const toY = lamp.y + Math.sin(rotation[ray]) * REACH
      const hit = raycast(engine, lamp.x, lamp.y, toX, toY)
      x[ray] = lamp.x
      y[ray] = lamp.y
      scaleX[ray] = hit?.distance ?? REACH // The shape is 1 pixel wide
    }
    // #endregion rays
  }, { name: 'lamp', after: 'collision' })
}
