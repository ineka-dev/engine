import type { Engine, NodeId } from '@ineka/engine'
import type { SceneData } from './data'
import { createFromTemplates, readScene } from './template'

export interface LoadOptions {
  /** The node to attach the loaded nodes to. By default, the root node. */
  parent?: NodeId
}

/**
 * Creates the nodes of a saved scene, next to the ones that are already there.
 *
 * Fields that no longer exist are ignored with a warning, and the ones that are missing get their default value,
 * so that an old save still loads. When something fails, no node is created: the error lists
 * everything that is wrong with the data, such as traits that no imported file defines.
 *
 * @example
 * ```ts
 * const [level] = loadScene(engine, await (await fetch('level-1.json')).json())
 * ```
 *
 * @returns The nodes at the top of the scene, in order.
 */
export function loadScene(engine: Engine, data: SceneData, options: LoadOptions = {}): NodeId[] {
  return createFromTemplates(engine, readScene(data), options.parent ?? engine.rootNode)
}
