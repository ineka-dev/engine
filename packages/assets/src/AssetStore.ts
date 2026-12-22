import type { AssetLoader, AssetSource, Engine } from '@ineka/engine'
import type { AssetFailure } from './AssetLoadError'
import { EngineError } from '@ineka/engine'
import { AssetLoadError } from './AssetLoadError'
import { getExtension, resolveUrl, shorten } from './url'

/** A file, or several versions of it: the first one that can be loaded is used. */
export type AssetFile = string | readonly string[]

/** What to load under a name. */
export type AssetDefinition = AssetFile | {
  src: AssetFile
  /** The loader to use, for a URL whose extension does not say it. */
  loader: AssetLoader<any>
}

type AnyLoader = AssetLoader<any>

interface Candidate {
  url: string
  loader: AnyLoader | undefined
}

/** A file that is loaded or being loaded. Names with the same URL share it. */
interface Entry {
  readonly key: string
  readonly urls: readonly string[]
  /** The names that need it. It is freed when there are none left. */
  readonly names: Set<string>
  /** Never fails: it gives the reason. */
  result: Promise<Error | null>
  isLoaded: boolean
  asset: unknown
  loader: AnyLoader | undefined
}

interface NamedAsset {
  readonly entry: Entry
  /** The groups that need it. */
  readonly groups: Set<string>
}

/** Loads files, and keeps each of them as long as a group needs it. */
export class AssetStore implements AssetSource {
  private readonly _names: Map<string, NamedAsset> = new Map()
  private readonly _entries: Map<string, Entry> = new Map()
  /** To tell apart two loaders of the same URL. */
  private readonly _loaderIds: Map<AnyLoader | undefined, number> = new Map()

  constructor(
    private readonly _engine: Engine,
    private readonly _loaders: readonly AnyLoader[],
    private readonly _basePath: string,
  ) {}

  public get(name: string): unknown {
    const entry = this._names.get(name)?.entry
    return entry?.isLoaded ? entry.asset : undefined
  }

  /** The names that are ready, for messages. */
  public get loadedNames(): string[] {
    return [...this._names].filter(([, { entry }]) => entry.isLoaded).map(([name]) => name)
  }

  public async load(definitions: Record<string, AssetDefinition>, group: string, onProgress?: (done: number, total: number) => void): Promise<Record<string, unknown>> {
    const files = Object.entries(definitions).map(([name, definition]) => ({ name, candidates: this._getCandidates(definition) }))

    // Checked first, so that a mistake does not leave half of the files loading.
    for (const { name, candidates } of files) {
      const current = this._names.get(name)?.entry
      if (current && current.key !== this._getKey(candidates))
        throw new EngineError(this._engine, 'ENGINE:FAILURE', `The asset name "${name}" is already used for ${shorten(current.urls[0])}: choose another name, or unload it first`)
    }

    const named = files.map(({ name, candidates }) => ({ name, asset: this._claim(name, candidates, group) }))
    let done = 0
    onProgress?.(done, named.length)
    const errors = await Promise.all(named.map(async ({ name, asset }) => {
      const error = await asset.entry.result
      // Forgotten, so that it can be tried again.
      if (error)
        this._release(name, asset, group)
      onProgress?.(++done, named.length)
      return error
    }))

    const failures: AssetFailure[] = []
    named.forEach(({ name, asset }, index) => {
      const error = errors[index] ?? (asset.groups.has(group) ? null : new Error('it was unloaded before the end'))
      if (error)
        failures.push({ name, urls: asset.entry.urls, error })
    })
    if (failures.length > 0)
      throw new AssetLoadError(this._engine, failures)
    return Object.fromEntries(named.map(({ name, asset }) => [name, asset.entry.asset]))
  }

  public unload(group: string): void {
    for (const [name, asset] of this._names)
      this._release(name, asset, group)
  }

  public unloadAll(): void {
    for (const [name, asset] of this._names) {
      for (const group of asset.groups)
        this._release(name, asset, group)
    }
  }

  /** Marks a name as needed by a group, and starts loading it if nobody did. */
  private _claim(name: string, candidates: Candidate[], group: string): NamedAsset {
    let asset = this._names.get(name)
    if (!asset) {
      const key = this._getKey(candidates)
      let entry = this._entries.get(key)
      if (!entry) {
        entry = this._createEntry(key, candidates)
        this._entries.set(key, entry)
      }
      asset = { entry, groups: new Set() }
      this._names.set(name, asset)
    }
    asset.entry.names.add(name)
    asset.groups.add(group)
    return asset
  }

  private _release(name: string, asset: NamedAsset, group: string): void {
    // An old load that fails must not touch the asset that has taken its name since.
    if (!asset.groups.delete(group) || asset.groups.size > 0 || this._names.get(name) !== asset)
      return
    this._names.delete(name)
    asset.entry.names.delete(name)
    // Otherwise it is freed when its loading ends, unless a name has asked for it again by then.
    if (asset.entry.isLoaded)
      this._freeUnused(asset.entry)
  }

  private _freeUnused(entry: Entry): void {
    if (entry.names.size > 0)
      return
    this._entries.delete(entry.key)
    try {
      entry.loader?.unload?.(entry.asset)
    }
    catch (error) {
      // The other files still have to be freed.
      console.error(`Could not unload ${shorten(entry.urls[0])}:`, error)
    }
    entry.asset = undefined
  }

  private _createEntry(key: string, candidates: Candidate[]): Entry {
    const entry: Entry = {
      key,
      urls: candidates.map(({ url }) => url),
      names: new Set(),
      result: Promise.resolve(null),
      isLoaded: false,
      asset: undefined,
      loader: undefined,
    }
    entry.result = this._loadEntry(entry, candidates)
    return entry
  }

  private async _loadEntry(entry: Entry, candidates: Candidate[]): Promise<Error | null> {
    const reasons: string[] = []
    let cause: unknown
    for (const { url, loader } of candidates) {
      try {
        if (!loader)
          throw new Error(describeMissingLoader(url))
        const asset = await loader.load(url)
        // PixiJS does this for a file that it cannot read.
        if (asset === null || asset === undefined)
          throw new Error('its loader gave nothing, it may not know this kind of file')
        entry.asset = asset
        entry.loader = loader
        entry.isLoaded = true
        // Everything that wanted it can be gone by now.
        this._freeUnused(entry)
        return null
      }
      catch (error) {
        cause = error
        const reason = error instanceof Error ? error.message : String(error)
        reasons.push(candidates.length > 1 ? `${shorten(url)}: ${reason}` : reason)
      }
    }
    // Not at once: the entry is only registered after this call.
    await Promise.resolve()
    this._entries.delete(entry.key)
    return new Error(reasons.join('; ') || 'there is no URL', { cause })
  }

  private _getCandidates(definition: AssetDefinition): Candidate[] {
    const { src, loader } = typeof definition === 'object' && 'src' in definition ? definition : { src: definition, loader: undefined }
    return [src].flat().map(url => ({
      url: resolveUrl(this._basePath, url),
      loader: loader ?? this._loaders.find(({ extensions }) => extensions.includes(getExtension(url))),
    }))
  }

  private _getKey(candidates: Candidate[]): string {
    return candidates.map(({ url, loader }) => {
      if (!this._loaderIds.has(loader))
        this._loaderIds.set(loader, this._loaderIds.size)
      return `${this._loaderIds.get(loader)} ${url}`
    }).join('\n')
  }
}

function describeMissingLoader(url: string): string {
  const extension = getExtension(url)
  const kind = extension ? `the extension .${extension}` : 'a file without extension'
  return `no loader for ${kind}, add one to assetsPlugin({ loaders }) or name it with { src, loader }`
}
