import type { DebugDraw } from '@ineka/engine'
import { Transform } from '@ineka/engine'
import { Collider } from './Collider'
import { isTouching } from './contacts'
import { getLoops } from './outline'

const SOLID = '#4ade80'
const SENSOR = '#38bdf8'
const TOUCHING = '#fb7185'

/** Draws the outline of each shape where its node is shown. */
export function drawColliders(draw: DebugDraw): void {
  const { engine } = draw
  const { data } = engine.get(Transform)
  const { width, height, radius, offsetX, offsetY, isSensor, outline } = engine.get(Collider).data
  const query = engine.query(Transform, Collider)

  for (let i = 0; i < query.activeNodeCount; i++) {
    const id = query.activeNodes[i]
    const color = isTouching(engine, id) ? TOUCHING : isSensor[id] ? SENSOR : SOLID
    const cos = Math.cos(data.worldRotation[id])
    const sin = Math.sin(data.worldRotation[id])
    const scaleX = data.worldScaleX[id]
    const scaleY = data.worldScaleY[id]
    const toX = (x: number, y: number): number => data.worldX[id] + x * scaleX * cos - y * scaleY * sin
    const toY = (x: number, y: number): number => data.worldY[id] + x * scaleX * sin + y * scaleY * cos

    const shape = outline[id]
    if (shape) {
      for (const loop of getLoops(shape)) {
        loop.forEach((from, i) => {
          const to = loop[(i + 1) % loop.length]
          const [x1, y1, x2, y2] = [from.x + offsetX[id], from.y + offsetY[id], to.x + offsetX[id], to.y + offsetY[id]]
          draw.line(toX(x1, y1), toY(x1, y1), toX(x2, y2), toY(x2, y2), color)
        })
      }
      continue
    }
    if (radius[id] > 0) {
      draw.circle(toX(offsetX[id], offsetY[id]), toY(offsetX[id], offsetY[id]), radius[id] * Math.max(Math.abs(scaleX), Math.abs(scaleY)), color)
      continue
    }
    const left = offsetX[id] - width[id] / 2
    const right = offsetX[id] + width[id] / 2
    const top = offsetY[id] - height[id] / 2
    const bottom = offsetY[id] + height[id] / 2
    const corners = [[left, top], [right, top], [right, bottom], [left, bottom]]
    for (let corner = 0; corner < 4; corner++) {
      const [x1, y1] = corners[corner]
      const [x2, y2] = corners[(corner + 1) % 4]
      draw.line(toX(x1, y1), toY(x1, y1), toX(x2, y2), toY(x2, y2), color)
    }
  }
}
