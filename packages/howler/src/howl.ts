import type { AssetLoader } from '@ineka/engine'
import type { HowlOptions } from 'howler'
import { Howl, Howler } from 'howler'

/** The sounds created by `sound()`. They belong to a single node, so they are unloaded with it. */
export const ownedSounds = new WeakSet<Howl>()

const failedSounds = new WeakSet<Howl>()

/** Whether the file of a sound could not be loaded. Howler would wait for it forever. */
export function hasFailed(howl: Howl): boolean {
  return failedSounds.has(howl)
}

/** The part of the sounds of howler that its types leave out: what `Howl.play` starts from. */
export interface HowlSound {
  /** It changes when howler uses the same object for another sound. */
  readonly _id: number
  _volume: number
  _rate: number
  _loop: boolean
}

/**
 * Takes a sound that is not used, with the values of its `Howl`. It plays with `howl.play(sound._id)`.
 *
 * `Howl.play` alone takes one and starts it at once. The audio runs on its own thread: it could then
 * play the first milliseconds at full volume, before howler is told the right one, and that clicks.
 */
export function takeSound(howl: Howl): HowlSound {
  return (howl as unknown as { _inactiveSound: () => HowlSound })._inactiveSound()
}

/** Creates a `Howl` that says when its file cannot be loaded, which howler does not. */
export function createHowl(options: HowlOptions): Howl {
  const howl: Howl = new Howl({
    ...options,
    onloaderror: (id, error) => {
      // Without audio on the machine, there is nothing to fix.
      if (!Howler.noAudio && howl.state() !== 'loaded') {
        failedSounds.add(howl)
        console.warn(`The sound ${[options.src].flat().join(', ')} could not be loaded: ${describe(error)}`)
      }
      options.onloaderror?.(id, error)
    },
  })
  return howl
}

export function unloadHowl(howl: Howl): void {
  // Without audio there is nothing to free, and howler fails in Node.js.
  if (!Howler.noAudio)
    howl.unload()
}

/** HTML5 audio only gives the code of a `MediaError`. */
function describe(error: unknown): string {
  return typeof error === 'string' ? error : `the browser cannot read this file (error ${error})`
}

const EXTENSIONS = ['mp3', 'mpeg', 'opus', 'ogg', 'oga', 'wav', 'aac', 'caf', 'm4a', 'm4b', 'weba', 'webm', 'flac']

function getFormat(url: string): string {
  const match = /^data:audio\/(?:x-)?([^;,]+)/i.exec(url) ?? /\.([^./]+)$/.exec(url.split(/[?#]/, 1)[0])
  const format = match?.[1].toLowerCase() ?? ''
  // The format only decides whether howler tries: the browser then looks at the content.
  // For a URL without a known extension, this gives one that all browsers read.
  return EXTENSIONS.includes(format) ? format : 'wav'
}

/**
 * Loads sounds for `@ineka/assets`. They are decoded once and ready to play at once.
 *
 * On a machine without audio, the sounds load but nothing plays: the game can start anyway.
 *
 * @example
 * ```ts
 * engine.use(assetsPlugin({ loaders: [soundLoader] }))
 * await loadAssets(engine, { explosion: 'explosion.mp3' })
 * playSound(engine, 'explosion')
 * ```
 */
export const soundLoader: AssetLoader<Howl> = {
  extensions: EXTENSIONS,
  load: url => new Promise((resolve, reject) => {
    const howl: Howl = new Howl({
      src: url,
      format: getFormat(url),
      onload: () => resolve(howl),
      onloaderror: (_id, error) => {
        if (Howler.noAudio) {
          resolve(howl)
          return
        }
        // Already loaded when a later error comes: the promise ignores it, and so must this.
        if (howl.state() === 'loaded')
          return
        unloadHowl(howl)
        reject(new Error(describe(error)))
      },
    })
  }),
  unload: unloadHowl,
}
