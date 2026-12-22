import type { Engine, NodeId } from '@ineka/engine'
import { defineTrait, i32, Transform } from '@ineka/engine'
import * as PIXI from 'pixi.js'
import { findAsset, isDestroyed, warnOnce } from './assets'
import { Sprite } from './sprite'

/**
 * Global Trait Definition for a sprite animated with the frames of a spritesheet.
 * It chooses the texture of the {@link Sprite} of the node, and adds one when there is none.
 *
 * Another `animation` starts from its first frame. Set `frame` to 0 to play the same one again,
 * and `fps` to 0 to stop it. It stops by itself while the engine is paused.
 *
 * @example
 * ```ts
 * const hero = createNode(engine, [
 *   Transform({ x: 100 }),
 *   SpriteAnimation({ sheet: 'hero.json', animation: 'run' }),
 * ])
 *
 * engine.get(SpriteAnimation).data.animation[hero] = 'jump'
 * ```
 */
export const SpriteAnimation = defineTrait({
  /** The name or the URL of the spritesheet. */
  sheet: '',
  /** One of the `animations` of the spritesheet. Empty for all its frames, in the order of the file. */
  animation: '',
  /** Frames per second. */
  fps: 12,
  loop: true,

  // Computed while it plays:
  /** The index of the frame that is shown. */
  frame: i32(),
  /** Whether an animation that does not loop has reached its end. Its last frame stays. */
  finished: false,
}, {
  name: 'SpriteAnimation',
  plugin: 'pixi',
  requires: [Transform, Sprite],
  autoAdd: [Transform, Sprite],
  transient: ['frame', 'finished'],
  editor: { fields: { fps: { min: 0 }, frame: { readonly: true }, finished: { readonly: true } } },
})

interface Playing {
  sheetName: string
  animation: string
  sheet: PIXI.Spritesheet | null
  /** Empty until the spritesheet is loaded. */
  frames: readonly PIXI.Texture[]
  /** How much of the current frame has been shown, from 0 to 1. */
  progress: number
}

/** Plays the animations, and tells which texture to show. */
export class Animations {
  private readonly _playing = new Map<NodeId, Playing>()

  constructor(private readonly _engine: Engine) {
    _engine.get(SpriteAnimation).onRemove(nodeId => this._playing.delete(nodeId))
  }

  public has(nodeId: NodeId): boolean {
    return this._engine.has(nodeId, SpriteAnimation)
  }

  public getFrame(nodeId: NodeId): PIXI.Texture | null {
    // Before the index: another animation starts from its first frame.
    const { frames } = this._get(nodeId)
    return frames[this._engine.get(SpriteAnimation).data.frame[nodeId]] ?? null
  }

  public advance(delta: number): void {
    const { data, activeNodes, activeNodeCount } = this._engine.get(SpriteAnimation)
    for (let i = 0; i < activeNodeCount; i++) {
      const nodeId = activeNodes[i]
      const playing = this._get(nodeId)
      const last = playing.frames.length - 1
      if (last < 0 || !(data.fps[nodeId] > 0) || (data.finished[nodeId] && !data.loop[nodeId] && data.frame[nodeId] === last))
        continue

      // Counted in frames and not in seconds: the speed can change without a jump.
      playing.progress += delta * data.fps[nodeId]
      const steps = Math.floor(playing.progress)
      playing.progress -= steps
      const frame = data.frame[nodeId] + steps
      const isOver = frame > last && !data.loop[nodeId]
      data.frame[nodeId] = isOver ? last : frame % (last + 1)
      data.finished[nodeId] = isOver ? 1 : 0
    }
  }

  private _get(nodeId: NodeId): Playing {
    const { data } = this._engine.get(SpriteAnimation)
    const [sheetName, animation] = [data.sheet[nodeId], data.animation[nodeId]]
    let playing = this._playing.get(nodeId)
    if (playing?.sheetName !== sheetName || playing.animation !== animation) {
      // The first time, the node may have been given a frame to start from.
      if (playing)
        data.frame[nodeId] = data.finished[nodeId] = 0
      playing = { sheetName, animation, sheet: null, frames: [], progress: 0 }
      this._playing.set(nodeId, playing)
    }
    if (sheetName && (!playing.sheet || isDestroyed(playing.sheet))) {
      playing.sheet = findAsset(this._engine, sheetName, PIXI.Spritesheet)
      playing.frames = playing.sheet ? this._findFrames(playing.sheet, playing) : []
      if (!playing.sheet)
        warnOnce(this._engine, `No spritesheet is loaded as "${sheetName}": nothing is drawn until it is. Load it with @ineka/assets, or with PIXI.Assets.load`)
    }
    return playing
  }

  private _findFrames(sheet: PIXI.Spritesheet, { sheetName, animation }: Playing): readonly PIXI.Texture[] {
    if (!animation)
      return Object.values(sheet.textures)
    const frames = sheet.animations[animation]
    if (!frames)
      warnOnce(this._engine, `The spritesheet "${sheetName}" has no animation "${animation}". It has: ${Object.keys(sheet.animations).join(', ') || 'none'}`)
    return frames ?? []
  }
}
