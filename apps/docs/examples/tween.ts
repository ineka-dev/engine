import type { Engine } from '@ineka/engine'
import { createNode, Transform } from '@ineka/engine'
import { Shape, Text } from '@ineka/pixi'
import { easeInOutSine, easeInQuad, easeOutBack, easeOutBounce, easeOutCubic, easeOutElastic, linear, tween } from '@ineka/tween'

const EASINGS = { linear, easeInQuad, easeOutCubic, easeInOutSine, easeOutBack, easeOutElastic, easeOutBounce }

export function setup(engine: Engine): void {
  Object.entries(EASINGS).forEach(([name, ease], row) => {
    const y = 45 + row * 45
    createNode(engine, [Transform({ x: 20, y }), Text({ text: name, size: 14, font: 'Inter, sans-serif', color: '#7d8086', anchorX: 0 })])
    createNode(engine, [Transform({ x: 380, y }), Shape({ width: 424, height: 24, cornerRadius: 12, color: '#7d808620' })])
    const ball = createNode(engine, [Transform({ x: 180, y }), Shape({ kind: 'circle', width: 24, height: 24, color: '#2b90ff' })])
    tween(engine, ball, Transform, { x: 580 }, { duration: 1.4, delay: 0.4, ease, repeat: Infinity, yoyo: true })
  })
}
