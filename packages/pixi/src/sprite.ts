import type { Engine } from '@ineka/engine'
import type { Animations } from './animation'
import type { Drawing } from './drawing'
import { defineTrait, Transform } from '@ineka/engine'
import * as PIXI from 'pixi.js'
import { findAsset, warnOnce } from './assets'
import { ANCHOR_HINT, toColor } from './drawing'

/**
 * Global Trait Definition for an image, centered on its node by default.
 *
 * The texture is given by name: the one it has in `@ineka/assets`, the URL or the alias it was loaded
 * with by `PIXI.Assets`, or the name of a frame of a spritesheet. While it is not loaded, nothing is
 * drawn. Use the scale of the node to change its size.
 *
 * @example
 * ```ts
 * await PIXI.Assets.load('hero.png')
 * createNode(engine, [Transform({ x: 100 }), Sprite({ texture: 'hero.png' })])
 * ```
 */
export const Sprite = defineTrait({
  texture: '',
  /** Which point of the image is on the node: 0 for the left, 0.5 for the center, 1 for the right. */
  anchorX: 0.5,
  /** 0 for the top, 0.5 for the center, 1 for the bottom. */
  anchorY: 0.5,
  /** Any CSS color. It multiplies the ones of the image: white changes nothing. */
  tint: '#ffffff',
  /** Mirrors the image in place. The children of the node are not mirrored. */
  flipX: false,
  flipY: false,
}, {
  name: 'Sprite',
  plugin: 'pixi',
  requires: [Transform],
  autoAdd: [Transform],
  editor: { fields: { anchorX: ANCHOR_HINT, anchorY: ANCHOR_HINT } },
})

export function createSpriteDrawing(engine: Engine, animations: Animations): Drawing<typeof Sprite.schema, PIXI.Sprite> {
  return {
    trait: Sprite,
    create: () => new PIXI.Sprite(),
    update(object, data, nodeId) {
      const [flipX, flipY] = [data.flipX[nodeId], data.flipY[nodeId]]
      const [anchorX, anchorY] = [data.anchorX[nodeId], data.anchorY[nodeId]]
      // A mirrored image turns around its anchor: with the opposite one, it covers the same place.
      object.anchor.set(flipX ? 1 - anchorX : anchorX, flipY ? 1 - anchorY : anchorY)
      object.scale.set(flipX ? -1 : 1, flipY ? -1 : 1)
      object.tint = toColor(data.tint[nodeId])
    },
    refresh(object, data, nodeId, hasChanged) {
      const isAnimated = animations.has(nodeId)
      // Nothing to look for in most cases. The texture is destroyed when its asset is unloaded.
      if (!hasChanged && !isAnimated && object.visible && !object.texture.destroyed)
        return

      const name = data.texture[nodeId]
      let texture = isAnimated ? animations.getFrame(nodeId) : null
      if (!texture && name) {
        texture = findAsset(engine, name, PIXI.Texture)
        if (!texture)
          warnOnce(engine, `No texture is loaded as "${name}": nothing is drawn until it is. Load it with @ineka/assets, or with PIXI.Assets.load`)
      }
      object.texture = texture ?? PIXI.Texture.EMPTY
      object.visible = texture !== null
    },
  }
}
