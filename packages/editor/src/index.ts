import type { Plugin } from '@ineka/engine'
import type { EditorOptions } from './options'
import { captureLogs } from './lib/logs'
import { mountEditor } from './mount'

export { addCommand } from './lib/commands'
export type { CommandOptions } from './lib/commands'
export type { EditorContext, EditorOptions } from './options'

/**
 * An editor over the running game: scene tree, inspector, debug layers, console, command palette and performance.
 * Press F2 or the button in the corner to open it.
 *
 * It is a development tool. Bundlers replace it with an empty plugin in production builds,
 * so it can stay in the code of the game. Import it from `@ineka/editor/always`
 * to keep it in a production build.
 *
 * @example
 * ```ts
 * engine.use(editorPlugin())
 * ```
 */
export function editorPlugin(options: EditorOptions = {}): Plugin {
  return {
    id: 'editor',
    install(engine) {
      if (typeof document === 'undefined')
        return

      const logs = captureLogs()
      const unmount = mountEditor(engine, options, logs)
      // Not on the `destroy` event: a plugin loses its listeners when it is removed.
      return () => {
        unmount()
        logs.stop()
      }
    },
  }
}
