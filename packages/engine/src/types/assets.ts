/**
 * Loads one kind of file. Renderer and sound plugins export theirs, for `@ineka/assets`.
 */
export interface AssetLoader<T = unknown> {
  /** The extensions it reads, in lower case and without the dot. */
  extensions: readonly string[]
  load: (url: string) => Promise<T>
  /** Frees what `load` has returned. */
  unload?: (asset: T) => void
}

/** Where to find what has been loaded, by name. Set as `engine.context.assets` by `@ineka/assets`. */
export interface AssetSource {
  /** The asset, or undefined when it is not loaded. */
  get: (name: string) => unknown
}
