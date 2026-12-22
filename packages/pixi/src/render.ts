import { defineTrait, Transform } from '@ineka/engine'
import * as PIXI from 'pixi.js'

/**
 * Global Trait Definition for a node drawn with a PixiJS object of your own.
 *
 * It holds a live object, so it cannot be saved: use `Sprite`, `Shape` or `Text` for that.
 * The plugin adds this trait by itself to the nodes that have one of these, see `getContainer`.
 *
 * @example
 * ```ts
 * createNode(engine, [
 *   Transform({ x: 100 }),
 *   Render({ container: new PIXI.TilingSprite({ texture, width: 800, height: 600 }) }),
 * ])
 * ```
 */
export const Render = defineTrait({
  container: null as PIXI.Container | null,
}, {
  name: 'Render',
  plugin: 'pixi',
  requires: [Transform],
  transient: true,
})

/**
 * Kaplay-style Sprite factory, from a texture that is already loaded.
 *
 * @example
 * ```ts
 * const player = createNode(engine, [
 *   Transform({ x: 100 }),
 *   sprite(PIXI.Texture.from('hero.png'))
 * ])
 * ```
 */
export function sprite(texture: PIXI.Texture): ReturnType<typeof Render> {
  return Render({ container: new PIXI.Sprite(texture) })
}

/**
 * Kaplay-style Graphics factory.
 *
 * @example
 * ```ts
 * const box = createNode(engine, [
 *   Transform({ x: 0 }),
 *   graphics(g => g.rect(0, 0, 100, 100).fill(0xff0000))
 * ])
 * ```
 */
export function graphics(draw: (g: PIXI.Graphics) => void): ReturnType<typeof Render> {
  const g = new PIXI.Graphics()
  draw(g)
  return Render({ container: g })
}
