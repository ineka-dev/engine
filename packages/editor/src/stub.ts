import type { Plugin } from '@ineka/engine'

/** What production builds get in place of the editor. */
export function editorPlugin(): Plugin {
  return { id: 'editor', install() {} }
}

/** Keeps nothing: bundlers then remove the command from the released game. */
export function addCommand(): () => void {
  return () => {}
}
