import type { Engine, NodeId } from '@ineka/engine'
import type { Howl, HowlOptions } from 'howler'
import type { FadeOptions, PlayingSound, PlaySoundOptions } from './Voice'
import { getNodeRef, NO_NODE } from '@ineka/engine'
import { Audio } from './Audio'
import { createHowl, ownedSounds } from './howl'
import { findMixer, getMixer, playNode } from './plugin'
import { clamp } from './Voice'

export { Audio } from './Audio'
export { soundLoader } from './howl'
export { howlerPlugin } from './plugin'
export type { HowlerPluginOptions } from './plugin'
export type { FadeOptions, PlayingSound, PlaySoundOptions } from './Voice'

// Nodes

/**
 * Kaplay-style Sound factory: loads a file for a single node, and unloads it with the node.
 * For a sound used by several nodes, load it once with `@ineka/assets` and use `Audio({ asset })`.
 *
 * @example
 * ```ts
 * const enemy = createNode(engine, [
 *   sound('explosion.mp3')
 * ])
 * ```
 */
export function sound(src: string | string[], options: Omit<HowlOptions, 'src'> = {}): ReturnType<typeof Audio> {
  // The trait has these ones, so that they can be changed later.
  const { volume, rate, loop, autoplay, ...howlOptions } = options
  const howl = createHowl({ ...howlOptions, src })
  ownedSounds.add(howl)
  return Audio({ sound: howl, volume, rate, loop, autoplay })
}

/**
 * Plays the sound of a node. Returns its howler ID, or null when there is nothing to play.
 *
 * A short sound that is already playing goes on to its end under the new one.
 * A sound that loops or is paused starts again.
 *
 * @example
 * ```ts
 * play(engine, enemyId)
 * play(engine, waterfallId, { fade: 0.5 })
 * ```
 */
export function play(engine: Engine, nodeId: NodeId, options: FadeOptions = {}): number | null {
  return playNode(engine, nodeId, options.fade)
}

/**
 * Stops the sound of a node.
 *
 * @example
 * ```ts
 * stop(engine, carId, { fade: 0.5 })
 * ```
 */
export function stop(engine: Engine, nodeId: NodeId, options: FadeOptions = {}): void {
  const mixer = findMixer(engine)
  mixer?.waiting.delete(nodeId)
  mixer?.voices.forEach((voice) => {
    if (voice.nodeId !== nodeId)
      return
    voice.stop(options)
    mixer.clearSoundId(voice)
  })
}

/**
 * Pauses the sound of a node, until `resume`.
 *
 * @example
 * ```ts
 * pause(engine, radioId)
 * ```
 */
export function pause(engine: Engine, nodeId: NodeId): void {
  findMixer(engine)?.voices.forEach(voice => voice.nodeId === nodeId && voice.pause())
}

/** Resumes the sound of a node after `pause`, from where it was. Does nothing when it was not paused. */
export function resume(engine: Engine, nodeId: NodeId): void {
  findMixer(engine)?.voices.forEach(voice => voice.nodeId === nodeId && voice.resume())
}

/** Whether the sound of a node is playing. A paused sound is not. */
export function isPlaying(engine: Engine, nodeId: NodeId): boolean {
  for (const voice of findMixer(engine)?.voices ?? []) {
    if (voice.nodeId === nodeId && voice.isPlaying)
      return true
  }
  return false
}

// Without a node

/**
 * Plays a sound that does not belong to a node: it always goes to its end.
 * This is the way to play the explosion of a node that is being destroyed.
 *
 * Returns null when there is nothing to play. A sound that is not loaded gives a warning, and no error.
 *
 * @param engine The engine instance.
 * @param sound The name of a sound loaded with `@ineka/assets`, or a `Howl`.
 *
 * @example
 * ```ts
 * playSound(engine, 'click')
 * playSound(engine, 'explosion', { at: { x: 200, y: 80 }, rate: 0.9 + Math.random() * 0.2 })
 *
 * const alarm = playSound(engine, 'alarm', { loop: true })
 * alarm?.stop({ fade: 1 })
 * ```
 */
export function playSound(engine: Engine, sound: string | Howl, options: PlaySoundOptions = {}): PlayingSound | null {
  const mixer = getMixer(engine)
  const howl = typeof sound === 'string' ? mixer.requireSound(sound) : sound
  return howl && mixer.start(howl, options)
}

/**
 * Plays a music in a loop, in the `music` group, in place of the current one. One fades out while the
 * other fades in, in one second unless `fade` says otherwise.
 *
 * Does nothing when this music is already playing, so that two levels can ask for the same one.
 *
 * @example
 * ```ts
 * playMusic(engine, 'forest', { fade: 3 })
 * ```
 */
export function playMusic(engine: Engine, sound: string | Howl, options: PlaySoundOptions = {}): PlayingSound | null {
  const mixer = getMixer(engine)
  const howl = typeof sound === 'string' ? mixer.requireSound(sound) : sound
  if (howl && mixer.music?.howl === howl && !mixer.music.isFadingOut)
    return mixer.music

  const { fade = 1 } = options
  stopMusic(engine, { fade })
  mixer.music = howl && mixer.start(howl, { loop: true, group: 'music', ...options, fade })
  return mixer.music
}

/** Stops the music, in one second unless `fade` says otherwise. */
export function stopMusic(engine: Engine, { fade = 1 }: FadeOptions = {}): void {
  const mixer = findMixer(engine)
  mixer?.music?.stop({ fade })
  if (mixer)
    mixer.music = null
}

// Volume

/**
 * Sets the volume of a group of sounds, from 0 to 1, or of everything without a group.
 * Sounds are in the group `effects` and the music in `music`, but any name works.
 *
 * @example
 * ```ts
 * setVolume(engine, 0.8)
 * setVolume(engine, 0.5, 'music')
 * ```
 */
export function setVolume(engine: Engine, volume: number, group?: string): void {
  const mixer = getMixer(engine)
  mixer.getLevel(group).volume = clamp(volume, 0, 1)
  mixer.sync()
}

/** Gets the volume of a group of sounds, or the main one without a group. */
export function getVolume(engine: Engine, group?: string): number {
  return findMixer(engine)?.getLevel(group).volume ?? 1
}

/**
 * Mutes a group of sounds, or everything without a group. The sounds go on silently,
 * and the volume is the same as before once they are no longer muted.
 *
 * @example
 * ```ts
 * setMuted(engine, !isMuted(engine))
 * ```
 */
export function setMuted(engine: Engine, muted: boolean, group?: string): void {
  const mixer = getMixer(engine)
  mixer.getLevel(group).isMuted = muted
  mixer.sync()
}

/** Whether a group of sounds was muted, or everything without a group. */
export function isMuted(engine: Engine, group?: string): boolean {
  return findMixer(engine)?.getLevel(group).isMuted ?? false
}

/**
 * Listens from a node, such as the player, in place of the center of the view.
 * With `null`, or once the node is destroyed, it is the center of the view again.
 *
 * @example
 * ```ts
 * setListener(engine, playerId)
 * ```
 */
export function setListener(engine: Engine, nodeId: NodeId | null): void {
  getMixer(engine).listener = nodeId === null ? NO_NODE : getNodeRef(engine, nodeId)
}
