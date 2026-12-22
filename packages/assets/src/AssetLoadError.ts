import type { Engine } from '@ineka/engine'
import { EngineError } from '@ineka/engine'
import { shorten } from './url'

export interface AssetFailure {
  name: string
  /** The URLs that were tried. */
  urls: readonly string[]
  /** Why. The original error is its `cause`. */
  error: Error
}

/**
 * Thrown by {@link loadAssets} once all the files are done, when some of them have failed.
 * The other ones are loaded and can be used.
 */
export class AssetLoadError extends EngineError {
  constructor(engine: Engine, public readonly failures: readonly AssetFailure[]) {
    const lines = failures.map(({ name, urls, error }) => `${name} (${urls.map(shorten).join(', ')}): ${error.message}`)
    super(engine, 'ENGINE:FAILURE', `Could not load ${lines.length > 1 ? `${lines.length} assets:\n- ` : ''}${lines.join('\n- ')}`)
    this.name = 'AssetLoadError'
  }
}
