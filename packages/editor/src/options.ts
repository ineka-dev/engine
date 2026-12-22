import type { DebugLayer } from '@ineka/engine'

/** What other tools can read of the editor, as `engine.context.editor`. */
export interface EditorContext {
  /** The addresses of the selected nodes, such as `Ball#12`. */
  readonly selection: () => string[]
}

declare module '@ineka/engine' {
  interface EngineContext {
    /** Set by `@ineka/editor`, and never in production builds. */
    editor?: EditorContext
  }
}

export interface EditorOptions {
  /**
   * Whether the editor starts open. After that, it remembers how it was left.
   * @default false
   */
  open?: boolean
  /**
   * The key that opens and closes the editor, as in `KeyboardEvent.key`.
   * @default 'F2'
   */
  hotkey?: string
  /**
   * The key that opens the command palette, with Ctrl or ⌘. Set it to `false` for no shortcut.
   * @default 'k'
   */
  paletteHotkey?: string | false
  /**
   * Your own debug layers, by name.
   * @example
   * ```ts
   * layers: { Spawns: draw => draw.circle(100, 100, 20) }
   * ```
   */
  layers?: Record<string, DebugLayer>
  /**
   * Values and functions made available in the console, by name.
   * Functions are also in the command palette: to describe them, use `addCommand`.
   * @example
   * ```ts
   * commands: { win: () => loadLevel(2) }
   * ```
   */
  commands?: Record<string, unknown>
}
