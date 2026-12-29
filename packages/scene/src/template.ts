import type { Engine, NodeId, TraitDefinition, TraitInitializer } from '@ineka/engine'
import type { NodeData, SceneData, TraitData } from './data'
import { EngineError, findSimilarName, findTrait, getNodeRef, removeTrait } from '@ineka/engine'
import { copy, failure, VERSION } from './data'

/** A trait to give to a node. */
export interface TraitTemplate {
  def: TraitDefinition<any>
  /** `null` when the node must not have this trait, even if another one adds it. */
  values: TraitData | null
  /** The fields that hold a node: its index in the list of templates. */
  refs: Record<string, number>
  /** The fields whose value has to be copied for each node. */
  copies: string[]
}

/** A node to create, after its parent. */
export interface NodeTemplate {
  /** The ID that it has in the saved data. */
  id?: number
  /** Its index in the list, or -1 when it is at the top. */
  parent: number
  /** In the order to add them. */
  traits: TraitTemplate[]
  /** Makes the rest of the traits, for each new node. */
  factories: readonly TraitFactory[]
}

export type TraitFactory = (engine: Engine) => TraitInitializer[]

// Reading saved data

/** Checks saved data and prepares its nodes. Reports all the problems at once, before anything is created. */
export function readScene(data: SceneData): NodeTemplate[] {
  if (typeof data !== 'object' || data === null || !Array.isArray(data.nodes))
    throw failure('This is not a saved scene: it must be an object with a list of nodes')
  if (data.version !== VERSION)
    throw failure(`Cannot read a scene saved with version ${data.version} of the format, only version ${VERSION}: ${data.version > VERSION ? 'update @ineka/scene' : 'the data is not valid'}`)

  const problems = new Set<string>()
  const ignored = new Set<string>()
  const templates: NodeTemplate[] = []
  const indexById = new Map<number, number>()
  const readNode = (node: NodeData, parent: number): void => {
    if (typeof node !== 'object' || node === null) {
      problems.add('A node is not an object')
      return
    }
    const index = templates.length
    const traits = Object.entries(node.traits ?? {}).map(([name, values]) => readTrait(name, values, problems, ignored)).filter(trait => trait !== null)
    templates.push({ id: node.id, parent, traits: sortTraits(traits), factories: [] })
    if (node.id !== undefined) {
      if (indexById.has(node.id))
        problems.add(`Two nodes have the ID ${node.id}`)
      indexById.set(node.id, index)
    }
    for (const child of node.children ?? [])
      readNode(child, index)
  }
  for (const node of data.nodes)
    readNode(node, -1)
  if (problems.size > 0)
    throw failure('Cannot load the scene:', problems)
  if (ignored.size > 0)
    console.warn(['The scene was loaded, except for these fields that do not exist:', ...ignored].join('\n- '))

  // From the IDs of the file to places in the list. A node that is not there gives an empty reference.
  for (const { traits } of templates) {
    for (const { refs } of traits) {
      for (const key of Object.keys(refs)) {
        const index = indexById.get(refs[key])
        if (index === undefined)
          delete refs[key]
        else
          refs[key] = index
      }
    }
  }
  return templates
}

function readTrait(name: string, data: TraitData | null, problems: Set<string>, ignored: Set<string>): TraitTemplate | null {
  const def = findTrait(name)
  if (!def) {
    // A removed trait that no longer exists is not missed.
    if (data !== null)
      problems.add(`Unknown trait ${name}: import the package or the file that defines it`)
    return null
  }
  if (def.transient === true)
    return null
  if (data === null)
    return { def, values: null, refs: {}, copies: [] }

  const keys = def.columns.map(({ key }) => key)
  for (const key of Object.keys(data)) {
    if (keys.includes(key))
      continue
    const meant = findSimilarName(key, keys)
    ignored.add(`${name}.${key}${meant ? `: did you mean ${meant}?` : ''}`)
  }

  const template = { def, values: {} as TraitData, refs: {} as Record<string, number>, copies: [] as string[] }
  for (const { key, kind, isNodeRef } of def.columns) {
    // Fields can come and go between two versions of a game.
    if (!Object.hasOwn(data, key) || def.transient.includes(key))
      continue
    const value = data[key]
    if (kind === 'number') {
      const number = value === 'NaN' || value === 'Infinity' || value === '-Infinity' ? Number(value) : value
      if (typeof number !== 'number')
        problems.add(`${name}.${key} must be a number, got ${JSON.stringify(value)}`)
      else if (isNodeRef)
        template.refs[key] = number
      else
        template.values[key] = number
    }
    else if (kind === 'boolean' && typeof value !== 'boolean') {
      problems.add(`${name}.${key} must be true or false, got ${JSON.stringify(value)}`)
    }
    else {
      template.values[key] = value
      if (typeof value === 'object' && value !== null)
        template.copies.push(key)
    }
  }
  return template
}

/**
 * Puts traits after the ones that they require or add: a trait added by another one would get its
 * default values first. Required traits that are missing are added.
 */
function sortTraits(traits: TraitTemplate[]): TraitTemplate[] {
  if (isSorted(traits))
    return traits
  const given = new Map(traits.filter(({ values }) => values !== null).map(trait => [trait.def, trait]))
  const sorted: TraitTemplate[] = []
  const done = new Set<TraitDefinition<any>>()
  const visiting = new Set<TraitDefinition<any>>()

  const visit = (def: TraitDefinition<any>, isRequired: boolean): void => {
    if (done.has(def) || visiting.has(def))
      return
    visiting.add(def)
    for (const added of def.autoAdd)
      visit(added, false)
    for (const required of def.requires)
      visit(required, !def.autoAdd.includes(required))
    visiting.delete(def)

    const trait = given.get(def)
    if (trait || isRequired) {
      done.add(def)
      sorted.push(trait ?? { def, values: {}, refs: {}, copies: [] })
    }
  }
  for (const def of given.keys())
    visit(def, false)
  return [...sorted, ...traits.filter(({ values }) => values === null)]
}

// Creating nodes

/** Creates all the nodes, or none when something fails. Returns them in the order of the templates. */
export function createFromTemplates(engine: Engine, templates: readonly NodeTemplate[], parent: NodeId, overrides: readonly TraitInitializer[] = []): NodeId[] {
  const { graph } = engine
  if (!graph.isValid(parent))
    throw new EngineError(engine, 'NODE:FAILURE', `Cannot create nodes under node ${parent}: it does not exist or has been destroyed`)

  const ids: NodeId[] = []
  // Queries see all the nodes at once, and a destroyed ID is not used again before the end.
  engine.batch(() => {
    try {
      // The nodes come first, so that traits can refer to any of them.
      for (let i = 0; i < templates.length; i++)
        ids.push(graph.createNode())
      for (let i = 0; i < templates.length; i++)
        addTraits(engine, ids, i, templates[i], i === 0 ? overrides : [])
      for (let i = 0; i < templates.length; i++) {
        if (templates[i].parent !== -1)
          graph.addChild(ids[templates[i].parent], ids[i])
      }
      for (let i = 0; i < templates.length; i++) {
        if (templates[i].parent === -1)
          graph.addChild(parent, ids[i])
      }
    }
    catch (error) {
      for (const id of ids)
        destroyQuietly(engine, id)
      throw error
    }
  })
  return ids
}

function destroyQuietly(engine: Engine, nodeId: NodeId): void {
  try {
    engine.graph.destroyNode(nodeId)
  }
  catch (error) {
    // The first error is the one to report, and the other nodes have to go too.
    console.error(error)
  }
}

function addTraits(engine: Engine, ids: readonly NodeId[], index: number, template: NodeTemplate, overrides: readonly TraitInitializer[]): void {
  const nodeId = ids[index]
  let traits = template.traits
  const others: TraitInitializer[] = []
  if (template.factories.length > 0 || overrides.length > 0) {
    const merged = [...traits]
    for (const factory of template.factories)
      mergeTraits(merged, factory(engine), others)
    mergeTraits(merged, overrides, others)
    traits = sortTraits(merged)
  }

  for (const trait of traits) {
    if (trait.values === null)
      removeTrait(engine, nodeId, trait.def)
    else
      addTrait(engine, nodeId, trait, ids)
  }
  for (const initializer of others)
    initializer(engine, nodeId)
}

function addTrait(engine: Engine, nodeId: NodeId, trait: TraitTemplate, ids: readonly NodeId[]): void {
  let values = trait.values!
  const refs = Object.keys(trait.refs)
  if (refs.length > 0 || trait.copies.length > 0) {
    values = { ...values }
    for (const key of trait.copies)
      values[key] = copy(values[key])
    for (const key of refs)
      values[key] = getNodeRef(engine, ids[trait.refs[key]])
  }

  const instance = engine.get(trait.def)
  if (!instance.hasNode(nodeId)) {
    instance.addNode(nodeId, values)
    return
  }
  // Another trait or a hook has added it first, with values of its own.
  for (const { key, kind, default: defaultValue } of trait.def.columns) {
    if (values[key] === undefined && (trait.def.transient as readonly string[]).includes(key))
      continue
    const value = values[key] === undefined ? copy(defaultValue) : values[key]
    instance.data[key][nodeId] = kind === 'boolean' ? Number(value) : value
  }
}

/** Adds the traits of initializers to a list, field by field for the ones that are already there. */
function mergeTraits(traits: TraitTemplate[], initializers: readonly TraitInitializer[], others: TraitInitializer[]): void {
  for (const initializer of initializers) {
    const { def } = initializer
    if (!def) {
      others.push(initializer)
      continue
    }
    const values: TraitData = initializer.initial ?? {}
    const index = traits.findIndex(trait => trait.def === def)
    if (index === -1) {
      traits.push({ def, values, refs: {}, copies: [] })
      continue
    }
    const base = traits[index]
    const isKept = (key: string): boolean => !(key in values)
    traits[index] = {
      def,
      values: { ...base.values, ...values },
      refs: Object.fromEntries(Object.entries(base.refs).filter(([key]) => isKept(key))),
      copies: base.copies.filter(isKept),
    }
  }
}

function isSorted(traits: readonly TraitTemplate[]): boolean {
  return traits.every(({ def, values }, index) => {
    const isBefore = (other: TraitDefinition<any>): boolean => traits.findIndex(trait => trait.def === other) < index
    if (values === null)
      return index === traits.length - 1 || traits[index + 1].values === null
    return def.requires.every(other => isBefore(other) && traits.some(trait => trait.def === other)) && def.autoAdd.every(isBefore)
  })
}
