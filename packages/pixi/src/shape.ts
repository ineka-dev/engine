import type { Drawing } from './drawing'
import { defineTrait, Transform } from '@ineka/engine'
import * as PIXI from 'pixi.js'
import { ANCHOR_HINT, toColor } from './drawing'

/**
 * Global Trait Definition for a rectangle or a circle, centered on its node by default.
 *
 * @example
 * ```ts
 * createNode(engine, [
 *   Transform({ x: 400, y: 570 }),
 *   Shape({ width: 100, height: 20, color: '#ff8800', cornerRadius: 6 }),
 * ])
 * ```
 */
export const Shape = defineTrait({
  /** With different sizes, a circle is an ellipse. */
  kind: 'rectangle' as 'rectangle' | 'circle',
  width: 32,
  height: 32,
  /** Any CSS color, also `transparent` to only draw the outline. */
  color: '#ffffff',
  /** For rectangles. */
  cornerRadius: 0,
  /** Drawn inside the shape, so that it does not make it bigger. */
  outlineWidth: 0,
  outlineColor: '#000000',
  /** Which point of the shape is on the node: 0 for the left, 0.5 for the center, 1 for the right. */
  anchorX: 0.5,
  /** 0 for the top, 0.5 for the center, 1 for the bottom. */
  anchorY: 0.5,
}, {
  name: 'Shape',
  plugin: 'pixi',
  requires: [Transform],
  autoAdd: [Transform],
  editor: { fields: { width: { min: 0 }, height: { min: 0 }, cornerRadius: { min: 0 }, outlineWidth: { min: 0 }, anchorX: ANCHOR_HINT, anchorY: ANCHOR_HINT } },
})

export const shapeDrawing: Drawing<typeof Shape.schema, PIXI.Graphics> = {
  trait: Shape,
  create: () => new PIXI.Graphics(),
  update(graphics, data, nodeId) {
    const [width, height] = [data.width[nodeId], data.height[nodeId]]
    const [x, y] = [-data.anchorX[nodeId] * width, -data.anchorY[nodeId] * height]
    const outlineWidth = data.outlineWidth[nodeId]

    graphics.clear()
    if (!(width > 0 && height > 0))
      return
    if (data.kind[nodeId] === 'circle')
      graphics.ellipse(x + width / 2, y + height / 2, width / 2, height / 2)
    else if (data.cornerRadius[nodeId] > 0)
      graphics.roundRect(x, y, width, height, data.cornerRadius[nodeId])
    else
      graphics.rect(x, y, width, height)
    graphics.fill(toColor(data.color[nodeId]))
    if (outlineWidth > 0)
      graphics.stroke({ width: outlineWidth, color: toColor(data.outlineColor[nodeId]), alignment: 1 })
  },
}
