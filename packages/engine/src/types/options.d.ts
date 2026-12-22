/**
 * Options available to configure the Engine at initialization.
 * Missing properties will automatically fall back to their internal defaults.
 */
export interface EngineOptions {
  /**
   * A DOMString selector to the HTML element that contains the game.
   * Engine errors are dispatched on it as `ineka:error` events.
   * @default 'body'
   */
  container?: string
  /**
   * The number of `fixed-step` updates per second.
   * Frames themselves always follow the refresh rate of the display.
   * @default 60
   */
  framerate?: number | null

  /**
   * Initial maximum number of nodes the graph can hold.
   * If exceeded, the engine dynamically resizes all internal buffers.
   * @default 10000
   */
  initialCapacity?: number

  /**
   * Draw what `fixed-step` systems move where it is between two steps, so that it moves smoothly at
   * any refresh rate. It is shown up to one step late.
   * @default true
   */
  interpolate?: boolean

  /**
   * Lifecycle hooks that are called at specific points in the engine's runtime step.
   * Useful for external logic integration before and after systems run.
   */
  hooks?: {
    /**
     * Called at the very beginning of the engine's step loop.
     * @default () => { }
     */
    beforeStep?: () => void
    /**
     * Called at the very end of the engine's step loop, after all variable logic is processed.
     * @default () => { }
     */
    afterStep?: () => void
  }
}
