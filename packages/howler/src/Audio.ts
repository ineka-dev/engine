import type { Howl } from 'howler'
import { defineTrait, i32 } from '@ineka/engine'

/**
 * The sound of a node. Give it the name of an asset, or a `Howl` of your own.
 * It stops when the node is destroyed or loses this trait.
 *
 * All the values can be changed while the sound plays, except `asset`, `sound` and `autoplay`.
 *
 * @example
 * ```ts
 * const waterfall = createNode(engine, [
 *   Transform({ x: 400, y: 200 }),
 *   Audio({ asset: 'waterfall', loop: true, autoplay: true, range: 600 }),
 * ])
 * ```
 */
export const Audio = defineTrait({
  /** The name of a sound loaded with `@ineka/assets`. */
  asset: '',
  /** From 0 to 1. */
  volume: 1,
  /** The speed, which also changes the pitch: `2` is twice as fast and one octave higher. */
  rate: 1,
  loop: false,
  /** Plays once the node is created, as soon as the sound is loaded. */
  autoplay: false,
  /** Whose volume it follows, see {@link setVolume}. */
  group: 'effects',
  /**
   * How far from the listener it can be heard, in world units. The volume goes down with the distance,
   * and the sound comes from the left or from the right. With `0`, the position does not matter.
   */
  range: 0,
  /** Goes on while the engine is paused. */
  ignorePause: false,

  /** Played in place of `asset`. */
  sound: null as Howl | null,
  /** What `play` has returned last, for `Howl` methods. It is -1 when the sound has ended or is stopped. */
  soundId: i32(-1),
}, {
  name: 'Audio',
  plugin: 'howler',
  transient: ['sound', 'soundId'],
  editor: {
    fields: {
      volume: { type: 'slider', min: 0, max: 1, step: 0.01 },
      rate: { type: 'slider', min: 0.25, max: 4, step: 0.01 },
      range: { min: 0, step: 10 },
      soundId: { readonly: true },
    },
  },
})
