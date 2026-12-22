import type { Drawing } from './drawing'
import { defineTrait, Transform } from '@ineka/engine'
import * as PIXI from 'pixi.js'
import { ANCHOR_HINT, toColor } from './drawing'

/**
 * Global Trait Definition for a text, centered on its node by default.
 *
 * @example
 * ```ts
 * const score = createNode(engine, [
 *   Transform({ x: 16, y: 16 }),
 *   Text({ text: 'Score: 0', size: 32, anchorX: 0, anchorY: 0 }),
 * ])
 *
 * engine.get(Text).data.text[score] = 'Score: 10'
 * ```
 */
export const Text = defineTrait({
  text: '',
  size: 24,
  /** Any CSS color. */
  color: '#ffffff',
  /** The name of a font of the page, as in CSS. Load a web font before the text uses it. */
  font: 'sans-serif',
  /** How the lines are placed next to each other, when there are several. */
  align: 'center' as 'left' | 'center' | 'right',
  /** Longer lines continue on the next one. 0 for no limit. */
  wrapWidth: 0,
  /** Which point of the text is on the node: 0 for the left, 0.5 for the center, 1 for the right. */
  anchorX: 0.5,
  /** 0 for the top, 0.5 for the center, 1 for the bottom. */
  anchorY: 0.5,
}, {
  name: 'Text',
  plugin: 'pixi',
  requires: [Transform],
  autoAdd: [Transform],
  editor: { fields: { size: { min: 1 }, wrapWidth: { min: 0 }, anchorX: ANCHOR_HINT, anchorY: ANCHOR_HINT } },
})

export const textDrawing: Drawing<typeof Text.schema, PIXI.Text> = {
  trait: Text,
  create: () => new PIXI.Text(),
  update(object, data, nodeId) {
    // It may come from JavaScript, or from a file: a score is often a number.
    object.text = String(data.text[nodeId])
    object.anchor.set(data.anchorX[nodeId], data.anchorY[nodeId])
    object.style.fontSize = data.size[nodeId]
    object.style.fill = toColor(data.color[nodeId])
    object.style.fontFamily = data.font[nodeId]
    object.style.align = data.align[nodeId]
    object.style.wordWrap = data.wrapWidth[nodeId] > 0
    object.style.wordWrapWidth = data.wrapWidth[nodeId]
  },
}
