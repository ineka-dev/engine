import type { AssetLoader, Engine, Plugin } from '@ineka/engine'
import type { AssetDefinition } from './AssetStore'
import { EngineError } from '@ineka/engine'
import { AssetStore } from './AssetStore'
import { jsonLoader, textLoader } from './loaders'

export { AssetLoadError } from './AssetLoadError'
export type { AssetFailure } from './AssetLoadError'
export type { AssetDefinition, AssetFile } from './AssetStore'
export { jsonLoader, textLoader } from './loaders'

export interface AssetsPluginOptions {
  /**
   * What can be loaded, besides JSON and text. A file goes to the first loader that knows its extension,
   * so yours can also replace the ones for JSON and text.
   */
  loaders?: AssetLoader<any>[]
  /** Where the files are, for example `/assets`. It is not added to complete URLs, or to paths that start with `/`. */
  basePath?: string
}

export interface LoadAssetsOptions {
  /** The group these files belong to, to unload them together. Defaults to `default`. */
  group?: string
  /** Called at the start, then after each file, also when it has failed. */
  onProgress?: (done: number, total: number) => void
}

/** What {@link loadAssets} gives, by name. The type is only known for files with a `loader`. */
export type LoadedAssets<T extends Record<string, AssetDefinition>> = {
  [K in keyof T]: T[K] extends { loader: AssetLoader<infer A> } ? A : any
}

const DEFAULT_GROUP = 'default'

const stores = new WeakMap<Engine, AssetStore>()

function getStore(engine: Engine): AssetStore {
  const store = stores.get(engine)
  if (!store)
    throw new EngineError(engine, 'ENGINE:FAILURE', 'Assets need their plugin: call engine.use(assetsPlugin()) first')
  return store
}

/**
 * A Plugin that loads files and gives them by name, to the game and to the other plugins.
 * Uninstalling it, or destroying the engine, unloads everything.
 *
 * @example
 * ```ts
 * engine.use(assetsPlugin({ loaders: [textureLoader, soundLoader], basePath: '/assets' }))
 * ```
 */
export function assetsPlugin({ loaders = [], basePath = '' }: AssetsPluginOptions = {}): Plugin {
  return {
    id: 'assets',
    install(engine) {
      const store = new AssetStore(engine, [...loaders, jsonLoader, textLoader], basePath)
      stores.set(engine, store)
      engine.context.assets = store
      return () => {
        store.unloadAll()
        stores.delete(engine)
        delete engine.context.assets
      }
    },
  }
}

/**
 * Loads files under names of your choice. With several URLs, the first one that can be loaded is used:
 * give the best format first.
 *
 * A file is downloaded once, even when it is asked for several times or under several names.
 *
 * When files fail, the others are loaded anyway, then the promise fails with an {@link AssetLoadError}
 * that tells them all. Call it again to try only the failed ones again.
 *
 * @example
 * ```ts
 * await loadAssets(engine, {
 *   hero: 'hero.png',
 *   theme: ['theme.webm', 'theme.mp3'],
 *   level: 'levels/1.json',
 * }, { onProgress: (done, total) => bar.style.width = `${100 * done / total}%` })
 * ```
 *
 * @example <caption>By level</caption>
 * ```ts
 * await loadAssets(engine, { cave: 'cave.png' }, { group: 'level2' })
 * unloadAssets(engine, 'level1')
 * ```
 */
export async function loadAssets<const T extends Record<string, AssetDefinition>>(engine: Engine, files: T, { group = DEFAULT_GROUP, onProgress }: LoadAssetsOptions = {}): Promise<LoadedAssets<T>> {
  return await getStore(engine).load(files, group, onProgress) as LoadedAssets<T>
}

/**
 * Gets a loaded file by its name. Throws when it is not there: use {@link findAsset} for a file
 * that can still be loading.
 *
 * @example
 * ```ts
 * const level = getAsset<Level>(engine, 'level')
 * ```
 */
export function getAsset<T = any>(engine: Engine, name: string): T {
  const store = getStore(engine)
  const asset = store.get(name)
  if (asset === undefined)
    throw new EngineError(engine, 'ENGINE:FAILURE', `The asset "${name}" is not loaded. Loaded: ${store.loadedNames.join(', ') || 'nothing'}`)
  return asset as T
}

/**
 * Gets a file by its name, or undefined as long as it is not loaded.
 * Use it in a system that runs while files are still loading.
 *
 * @example
 * ```ts
 * const map = findAsset<Level>(engine, 'map')
 * if (map)
 *   drawMap(map)
 * ```
 */
export function findAsset<T = any>(engine: Engine, name: string): T | undefined {
  return getStore(engine).get(name) as T | undefined
}

/**
 * Unloads the files of a group, or the ones loaded without a group.
 * A file that another group has loaded too stays until that group is unloaded.
 *
 * Remove the nodes that use the files first.
 *
 * @example
 * ```ts
 * unloadAssets(engine, 'level1')
 * ```
 */
export function unloadAssets(engine: Engine, group: string = DEFAULT_GROUP): void {
  stores.get(engine)?.unload(group)
}
