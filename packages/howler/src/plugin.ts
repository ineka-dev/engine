import type { Engine, NodeId, Plugin } from '@ineka/engine'
import type { Howl } from 'howler'
import { EngineError } from '@ineka/engine'
import { Audio } from './Audio'
import { ownedSounds, unloadHowl } from './howl'
import { Mixer } from './Mixer'

export interface HowlerPluginOptions {
  /**
   * Called on each frame for the nodes that have a sound, to place it yourself with howler,
   * for example with `sound.pos()`. For the usual volume and stereo effect, use `Audio.range` instead.
   * `soundId` is -1 when the node plays nothing.
   */
  syncSpatial?: (nodeId: NodeId, sound: Howl, soundId: number) => void
}

const mixers = new WeakMap<Engine, Mixer>()

/** @internal */
export function findMixer(engine: Engine): Mixer | undefined {
  return mixers.get(engine)
}

/** @internal */
export function getMixer(engine: Engine): Mixer {
  const mixer = mixers.get(engine)
  if (!mixer)
    throw new EngineError(engine, 'ENGINE:FAILURE', 'Sounds need the howler plugin: call engine.use(howlerPlugin()) first')
  return mixer
}

/**
 * A Plugin that plays sounds with howler: the `Audio` trait of the nodes, and `playSound`.
 *
 * Sounds pause with the engine, and stop with their node. Uninstalling the plugin stops them all.
 *
 * @example
 * ```ts
 * engine.use(howlerPlugin())
 * ```
 */
export function howlerPlugin(options: HowlerPluginOptions = {}): Plugin {
  return {
    id: 'howler',
    install(engine) {
      const mixer = new Mixer(engine)
      mixers.set(engine, mixer)

      const audio = engine.get(Audio)
      const wait = (nodeId: NodeId): void => {
        if (audio.data.autoplay[nodeId])
          mixer.waiting.add(nodeId)
      }
      for (let i = 0; i < audio.activeNodeCount; i++)
        wait(audio.activeNodes[i])
      audio.onAdd(wait)

      audio.onRemove((nodeId) => {
        mixer.waiting.delete(nodeId)
        for (const voice of mixer.voices) {
          if (voice.nodeId === nodeId)
            voice.stop()
        }
        const howl = audio.data.sound[nodeId]
        if (howl && ownedSounds.has(howl))
          unloadHowl(howl)
      })

      engine.on('pause', () => mixer.setPaused(true))
      engine.on('resume', () => mixer.setPaused(false))

      // Not `engine.time.delta`: a fade takes the same time in slow motion, or in the menu of a paused game.
      let last = performance.now()
      engine.addSystem('render', () => {
        const now = performance.now()
        autoplay(engine, mixer)
        mixer.update((now - last) / 1000)
        last = now
        if (options.syncSpatial)
          syncNodes(engine, mixer, options.syncSpatial)
      }, { name: 'howler', after: ['camera', 'pixi'] })

      return () => {
        mixer.stopAll()
        mixers.delete(engine)
      }
    },
  }
}

function autoplay(engine: Engine, mixer: Mixer): void {
  for (const nodeId of mixer.waiting) {
    const { data } = engine.get(Audio)
    if ((engine.isPaused && !data.ignorePause[nodeId]) || !mixer.findNodeSound(nodeId))
      continue
    playNode(engine, nodeId)
  }
}

function syncNodes(engine: Engine, mixer: Mixer, sync: NonNullable<HowlerPluginOptions['syncSpatial']>): void {
  const query = engine.query(Audio)
  for (let i = 0; i < query.activeNodeCount; i++) {
    const nodeId = query.activeNodes[i]
    const howl = query.matches(nodeId) && mixer.findNodeSound(nodeId)
    if (howl)
      sync(nodeId, howl, query.traits[0].data.soundId[nodeId])
  }
}

/** @internal */
export function playNode(engine: Engine, nodeId: NodeId, fade?: number): number | null {
  const mixer = getMixer(engine)
  if (!engine.has(nodeId, Audio))
    return null
  mixer.waiting.delete(nodeId)

  const { data } = engine.get(Audio)
  const howl = data.sound[nodeId] ?? (data.asset[nodeId] ? mixer.requireSound(data.asset[nodeId]) : null)
  if (!howl)
    return null

  for (const voice of mixer.voices) {
    if (voice.nodeId === nodeId && (voice.loop || voice.isPaused) && !voice.isFadingOut)
      voice.stop()
  }
  const voice = mixer.start(howl, { fade }, nodeId)
  if (!voice)
    return null
  return data.soundId[nodeId] = voice.id
}
