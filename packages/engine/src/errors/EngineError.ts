import type { Engine } from '../core/Engine'
import type { EngineErrorCode } from '../types/errors'

/**
 * This class extends the native `Error` class to work with the engine.
 *
 * It also dispatches a custom event named `ineka:error` on the
 * engine container element to make it easier to display errors or
 * create debugging tools.
 *
 * The syntax for all custom events dispatched by Ineka uses the prefix `ineka:`
 * to prevent collisions with any other library.
 */
export class EngineError extends Error {
  /** The engine that throws the error, when there is one. */
  public readonly engine: Engine | null

  /** Identifies what failed. */
  public readonly code: EngineErrorCode

  constructor(engine: Engine | null, code: EngineErrorCode, message: string, options?: ErrorOptions) {
    super(`${message} (code: ${code})`, options)
    this.engine = engine
    this.code = code
    this.name = 'EngineError'

    // Dispatch a custom error event to the engine container.
    // This makes custom error display and debugging tools easier to make.
    engine?.container?.dispatchEvent(new CustomEvent('ineka:error', { detail: this }))
  }
}
