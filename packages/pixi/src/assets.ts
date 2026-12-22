import type { AssetLoader, Engine } from '@ineka/engine'
import * as PIXI from 'pixi.js'

type AssetType<T> = new (...args: any[]) => T

/** Finds what has been loaded under a name, by `@ineka/assets` or by PixiJS. */
export function findAsset<T extends PIXI.Texture | PIXI.Spritesheet>(engine: Engine, name: string, type: AssetType<T>): T | null {
  const asset = engine.context.assets?.get(name)
  if (asset instanceof type && !isDestroyed(asset))
    return asset
  // `get` logs a warning for what is not there.
  const cached = PIXI.Cache.has(name) ? PIXI.Cache.get<unknown>(name) : null
  return cached instanceof type && !isDestroyed(cached) ? cached : null
}

export function isDestroyed(asset: PIXI.Texture | PIXI.Spritesheet): boolean {
  return asset instanceof PIXI.Texture ? asset.destroyed : !asset.textures
}

const warnings = new WeakMap<Engine, Set<string>>()

/** Something that is wrong stays wrong on the next frame: say it once. */
export function warnOnce(engine: Engine, message: string): void {
  let messages = warnings.get(engine)
  if (!messages)
    warnings.set(engine, messages = new Set())
  if (messages.has(message))
    return
  messages.add(message)
  console.warn(message)
}

/** What `textureLoader` has loaded. PixiJS gives the same asset each time for the same URL. */
const loaded = new WeakMap<object, { url: string, uses: number }>()
/** The files being unloaded, by URL. */
const unloading = new Map<string, Promise<void>>()

async function load<T>(url: string): Promise<T> {
  // Until it is done, PixiJS would give the asset that it is about to destroy.
  await unloading.get(url)
  const asset = await PIXI.Assets.load<T>(url)
  if (typeof asset === 'object' && asset !== null) {
    const entry = loaded.get(asset) ?? { url, uses: 0 }
    entry.uses++
    loaded.set(asset, entry)
  }
  return asset
}

function unload(asset: object): void {
  const entry = loaded.get(asset)
  // Another name can still use the same file.
  if (!entry || --entry.uses > 0)
    return
  loaded.delete(asset)
  const { url } = entry
  unloading.set(url, PIXI.Assets.unload(url)
    .catch(error => console.error(`Could not unload ${url}:`, error))
    .finally(() => unloading.delete(url)))
}

/**
 * Loads images for `@ineka/assets`.
 *
 * @example
 * ```ts
 * engine.use(assetsPlugin({ loaders: [textureLoader] }))
 * ```
 */
export const textureLoader: AssetLoader<PIXI.Texture> = {
  extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'svg'],
  load,
  unload,
}

/**
 * Loads a spritesheet from its JSON file, which names its image, for `@ineka/assets`.
 * Its frames can then be used by name in `Sprite`.
 *
 * It has to be named for each file, because other data is JSON too.
 *
 * @example
 * ```ts
 * await loadAssets(engine, { hero: { src: 'hero.json', loader: spritesheetLoader } })
 * ```
 */
export const spritesheetLoader: AssetLoader<PIXI.Spritesheet> = {
  extensions: [],
  load,
  unload,
}
