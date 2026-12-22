import type { Engine, NodeId, TraitInitializer } from '@ineka/engine'
import type { SceneData } from './data'
import type { NodeTemplate, TraitFactory } from './template'
import { failure } from './data'
import { createFromTemplates, readScene } from './template'

/** A model of a node with its children, made by `definePrefab`. */
export interface Prefab {
  /** How many nodes each copy creates. */
  readonly nodeCount: number
}

class PrefabTemplate implements Prefab {
  constructor(public readonly templates: readonly NodeTemplate[]) {}

  public get nodeCount(): number { return this.templates.length }
}

function getTemplates(prefab: Prefab): readonly NodeTemplate[] {
  if (!(prefab instanceof PrefabTemplate))
    throw failure('This is not a prefab: make it with definePrefab')
  return prefab.templates
}

export interface PrefabOptions {
  /** What it starts from: another prefab, or a node saved with `saveScene`. */
  from?: Prefab | SceneData
  /**
   * Makes the traits, called for each new node: nodes never share a sprite or an array.
   * The fields given here replace the ones of `from`, and the other ones are kept.
   */
  traits?: (engine: Engine) => TraitInitializer[]
  /** Children to add, after the ones of `from`. */
  children?: Prefab[]
}

export interface SpawnOptions {
  /** The node to attach it to. By default, the root node. */
  parent?: NodeId
}

/**
 * Defines a node once, to create it many times with `spawnPrefab`.
 *
 * @example <caption>From code</caption>
 * ```ts
 * const Gun = definePrefab({ traits: () => [Transform({ x: 12 }), sprite(gunTexture)] })
 * const Tank = definePrefab({
 *   traits: () => [Transform(), sprite(tankTexture), Health({ value: 100 })],
 *   children: [Gun],
 * })
 * ```
 *
 * @example <caption>A variant</caption>
 * ```ts
 * const Boss = definePrefab({ from: Tank, traits: () => [Health({ value: 900 })] })
 * ```
 *
 * @example <caption>From a saved node</caption>
 * ```ts
 * const Tree = definePrefab({ from: await (await fetch('tree.json')).json() })
 * ```
 */
export function definePrefab({ from, traits, children = [] }: PrefabOptions): Prefab {
  const templates: NodeTemplate[] = []
  if (!from)
    templates.push({ parent: -1, traits: [], factories: [] })
  else
    templates.push(...'nodeCount' in from ? getTemplates(from) : readScene(from))
  if (templates.filter(({ parent }) => parent === -1).length !== 1)
    throw failure('A prefab must be made from one node: save it with saveScene(engine, node)')
  if (traits)
    templates[0] = { ...templates[0], factories: [...templates[0].factories, traits satisfies TraitFactory] }

  for (const child of children) {
    const offset = templates.length
    for (const template of getTemplates(child)) {
      templates.push({
        ...template,
        parent: template.parent === -1 ? 0 : template.parent + offset,
        // Its references count from its own first node.
        traits: template.traits.map(trait => ({ ...trait, refs: Object.fromEntries(Object.entries(trait.refs).map(([key, index]) => [key, index + offset])) })),
      })
    }
  }
  return new PrefabTemplate(templates)
}

/**
 * Creates a node from a prefab, with its children. The traits given here change its first node, field by field.
 *
 * @example
 * ```ts
 * const bullet = spawnPrefab(engine, Bullet, [Transform({ x, y })])
 * ```
 *
 * @returns The new node, attached to the root node or to `parent`.
 */
export function spawnPrefab(engine: Engine, prefab: Prefab, traits: TraitInitializer[] = [], options: SpawnOptions = {}): NodeId {
  return createFromTemplates(engine, getTemplates(prefab), options.parent ?? engine.rootNode, traits)[0]
}
