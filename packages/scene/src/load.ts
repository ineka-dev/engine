import type { Engine, NodeId } from '@ineka/engine'
import type { SceneData } from './data'
import { createFromTemplates, readScene } from './template'

export interface LoadOptions {
  /** The node to attach the loaded nodes to. By default, the root node. */
  parent?: NodeId
  /**
   * Called for each new node that has an ID in the data, once all of them are there.
   * Save with `keepIds` to give one to every node.
   */
  onNode?: (node: NodeId, savedId: number) => void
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
 * @example <caption>With nodes that the game keeps in a list of its own</caption>
 * ```ts
 * const save = { scene: saveScene(engine, engine.rootNode, { keepIds: true }), squad }
 *
 * const nodes = new Map<number, NodeId>()
 * loadScene(engine, save.scene, { onNode: (node, savedId) => nodes.set(savedId, node) })
 * squad = save.squad.map(id => nodes.get(id)!)
 * ```
 *
 * @returns The nodes at the top of the scene, in order.
 */
export function loadScene(engine: Engine, data: SceneData, options: LoadOptions = {}): NodeId[] {
  const templates = readScene(data)
  const nodes = createFromTemplates(engine, templates, options.parent ?? engine.rootNode)
  if (options.onNode) {
    templates.forEach(({ id }, index) => {
      if (id !== undefined)
        options.onNode!(nodes[index], id)
    })
  }
  return nodes.filter((_, index) => templates[index].parent === -1)
}
