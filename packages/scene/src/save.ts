import type { Engine, NodeId, TraitDefinition, TraitInstance } from '@ineka/engine'
import type { NodeData, SceneData, TraitData } from './data'
import { EngineError, findTrait, forEachChild, NO_NODE } from '@ineka/engine'
import { isSame, toJson, VERSION } from './data'

export interface SaveOptions {
  /**
   * Writes the ID that each node has now, for a game that also keeps nodes in its own lists and maps.
   * The `onNode` option of `loadScene` then gives the new node of each one.
   */
  keepIds?: boolean
  /** Receives what could not be saved. By default, it is shown in the console. */
  onWarnings?: (warnings: string[]) => void
}

/** What does not change from one node to the next. */
interface TraitWriter {
  trait: TraitInstance
  fields: { key: string, isNodeRef: boolean, isNumber: boolean, isFloat32: boolean, isBoolean: boolean, default: unknown }[]
}

/** A field that holds a node. It is written at the end, when all the saved nodes are known. */
interface PendingRef {
  values: TraitData
  key: string
  target: NodeId
}

/**
 * Copies nodes as plain JSON: a node with all its descendants, or the whole game without a root.
 * It only reads the game.
 *
 * Traits are saved by name, with the values that differ from their defaults, and without what they mark as
 * `transient`. What cannot be saved is left out and reported once: traits without a name, and values
 * that JSON cannot hold.
 *
 * Do not call it from a `render` system: at that moment, `Transform` holds smoothed positions.
 *
 * @example
 * ```ts
 * localStorage.setItem('save', JSON.stringify(saveScene(engine)))
 * ```
 */
export function saveScene(engine: Engine, root: NodeId = engine.rootNode, options: SaveOptions = {}): SceneData {
  const { graph } = engine
  if (!graph.isValid(root))
    throw new EngineError(engine, 'NODE:FAILURE', `Cannot save node ${root}: it does not exist or has been destroyed`)

  const warnings = new Set<string>()
  const writers: TraitWriter[] = []
  for (const trait of engine.traits) {
    if (trait.def.transient !== true && trait.activeNodeCount > 0)
      writers.push(createWriter(trait))
  }
  const saved = new Map<NodeId, NodeData>()
  const refs: PendingRef[] = []

  const saveNode = (nodeId: NodeId): NodeData => {
    const node: NodeData = options.keepIds ? { id: nodeId } : {}
    const traits = saveTraits(engine, nodeId, writers, refs, warnings)
    if (traits)
      node.traits = traits
    saved.set(nodeId, node)
    if (graph.firstChild[nodeId] !== NO_NODE) {
      const children: NodeData[] = node.children = []
      forEachChild(engine, nodeId, child => children.push(saveNode(child)))
    }
    return node
  }

  let nodes: NodeData[] = []
  if (root !== engine.rootNode) {
    nodes = [saveNode(root)]
  }
  else {
    forEachChild(engine, root, child => nodes.push(saveNode(child)))
    // Nodes work without a parent too.
    for (let id = 0; id < graph.maxNodes; id++) {
      if (id !== root && graph.isValid(id) && graph.parent[id] === NO_NODE)
        nodes.push(saveNode(id))
    }
    if (writers.some(({ trait }) => trait.hasNode(root)))
      warnings.add('The root node has traits, but only the nodes below it are saved')
  }

  let nextId = 1
  for (const { values, key, target } of refs) {
    const node = saved.get(target)
    if (node)
      values[key] = node.id ??= nextId++
  }

  if (engine.phase === 'render')
    warnings.add('It was saved during the render phase: positions are the smoothed ones')
  if (warnings.size > 0) {
    const report = options.onWarnings ?? (list => console.warn(['The scene was saved, except for:', ...list].join('\n- ')))
    report([...warnings])
  }
  return { version: VERSION, nodes }
}

function createWriter(trait: TraitInstance): TraitWriter {
  const { columns, transient } = trait.def
  return {
    trait,
    fields: columns.filter(({ key }) => !(transient as readonly string[]).includes(key)).map((column) => {
      const array = column.allocate(1)
      return {
        key: column.key,
        isNodeRef: column.isNodeRef,
        isNumber: column.kind === 'number',
        isFloat32: array instanceof Float32Array,
        isBoolean: column.kind === 'boolean',
        // As it is stored: 0.1 is not the same number in 32 bits.
        default: column.kind === 'object' ? column.default : array[0],
      }
    }),
  }
}

function saveTraits(engine: Engine, nodeId: NodeId, writers: TraitWriter[], refs: PendingRef[], warnings: Set<string>): Record<string, TraitData | null> | null {
  let traits: Record<string, TraitData | null> | null = null
  for (const { trait, fields } of writers) {
    if (!trait.hasNode(nodeId))
      continue
    const { def } = trait
    // The name gives back another trait, or none.
    if (findTrait(def.name) !== def) {
      warnings.add(findTrait(def.name)
        ? `${def.name}: another trait has the same name`
        : `${def.name}: it has no name of its own, give it one with defineTrait(schema, { name })`)
      continue
    }

    const values: TraitData = {}
    for (const field of fields) {
      const value = trait.data[field.key][nodeId]
      if (value === field.default)
        continue
      if (field.isNodeRef) {
        const target = engine.graph.resolveRef(value)
        if (target !== NO_NODE)
          refs.push({ values, key: field.key, target })
      }
      else if (field.isNumber) {
        if (!Object.is(value, field.default))
          values[field.key] = numberToJson(value, field.isFloat32)
      }
      else if (field.isBoolean) {
        values[field.key] = value === 1
      }
      else if (!isSame(value, field.default)) {
        try {
          values[field.key] = toJson(value)
        }
        catch (error) {
          warnings.add(`${def.name}.${field.key}: JSON cannot hold ${(error as Error).message}. If it can be made again, mark it with { transient: ['${field.key}'] }`)
        }
      }
    }
    traits ??= {}
    traits[def.name] = values
    for (const missing of findRemoved(engine, nodeId, def))
      traits[missing.name] = null
  }
  return traits
}

function numberToJson(value: number, isFloat32: boolean): number | string {
  // JSON has no other way to write these.
  if (!Number.isFinite(value))
    return String(value)
  if (!isFloat32 || Number.isInteger(value))
    return value
  // The short form of the same 32-bit number: 0.1 instead of 0.10000000149011612.
  const short = Number(value.toPrecision(7))
  return Math.fround(short) === value ? short : value
}

/** The traits that `def` adds by itself, but that the node has lost since. */
function findRemoved(engine: Engine, nodeId: NodeId, def: TraitDefinition<any>, seen: TraitDefinition<any>[] = [def]): TraitDefinition<any>[] {
  const removed: TraitDefinition<any>[] = []
  for (const added of def.autoAdd) {
    if (seen.includes(added))
      continue
    seen.push(added)
    if (!engine.has(nodeId, added) && added.transient !== true && findTrait(added.name) === added)
      removed.push(added)
    removed.push(...findRemoved(engine, nodeId, added, seen))
  }
  return removed
}
