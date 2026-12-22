import type { Engine } from '@ineka/engine'
import { addChild, createNode, Transform } from '@ineka/engine'
import { Display, Shape } from '@ineka/pixi'
import { easeInQuad, easeOutBack, easeOutCubic, sequence, tween, wait } from '@ineka/tween'

export function setup(engine: Engine): void {
  const chest = createNode(engine, [Transform({ x: 320, y: -60 }), Shape({ width: 100, height: 60, cornerRadius: 6, color: '#a8672f' })])
  const lid = createNode(engine, [Transform({ y: -38 }), Shape({ width: 108, height: 18, cornerRadius: 6, color: '#ffb020' })])
  const gem = createNode(engine, [Transform({ y: -20, rotation: Math.PI / 4 }), Shape({ width: 26, height: 26, color: '#4ade80' }), Display({ z: -1 })])
  addChild(engine, engine.rootNode, chest)
  addChild(engine, chest, lid)
  addChild(engine, chest, gem)

  // #region sequence
  sequence(engine, [
    () => tween(engine, chest, Transform, { y: 260 }, { duration: 0.5, ease: easeInQuad }),
    () => tween(engine, chest, Transform, { scaleX: 1.2, scaleY: 0.8 }, { duration: 0.1, repeat: 1, yoyo: true }),
    () => wait(engine, 0.4),
    () => [
      tween(engine, lid, Transform, { x: 70, y: -60, rotation: 1 }, { duration: 0.4, ease: easeOutCubic }),
      tween(engine, gem, Transform, { y: -120 }, { duration: 0.6, ease: easeOutBack }),
    ],
    () => wait(engine, 1.5),
    () => tween(engine, chest, Transform, { y: 460 }, { duration: 0.4, ease: easeInQuad }),
  ], { node: chest })
  // #endregion sequence
}
