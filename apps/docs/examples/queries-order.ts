import type { Engine, SystemFunction } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { Shape, Text } from '@ineka/pixi'

const Target = defineTrait({ time: 0 }, { name: 'Target' })

const moveSystem = defineSystem([Transform, Target], (engine, delta, id, transform, target) => {
  target.data.time[id] += delta
  transform.data.x[id] = 380 + Math.sin(target.data.time[id] * 5) * 200
})

function createRow(engine: Engine, y: number, label: string, color: string): SystemFunction {
  createNode(engine, [
    Transform({ x: 20, y }),
    Text({ text: label, size: 14, color: '#9aa4b5', anchorX: 0 }),
  ])
  const target = createNode(engine, [
    Target(),
    Transform({ y }),
    Shape({ kind: 'circle', width: 36, height: 36, color }),
  ])
  const outline = { color: 'transparent', outlineWidth: 4, outlineColor: '#d5dbe6' }
  const ring = createNode(engine, [
    Transform({ y }),
    Shape({ kind: 'circle', width: 60, height: 60, ...outline }),
  ])
  return (engine) => {
    const { x } = engine.get(Transform).data
    x[ring] = x[target]
  }
}

export function setup(engine: Engine): void {
  const followLate = createRow(engine, 110, 'before: \'move\'', '#f87171')
  const follow = createRow(engine, 250, 'after: \'move\'', '#4ade80')

  // #region order
  engine.addSystem('fixed-step', moveSystem, { name: 'move' })
  engine.addSystem('fixed-step', followLate, { name: 'follow-late', before: 'move' })
  engine.addSystem('fixed-step', follow, { name: 'follow', after: 'move' })
  // #endregion order
}
