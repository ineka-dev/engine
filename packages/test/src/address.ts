import type { Engine, NodeId, TraitInstance } from '@ineka/engine'
import { findSimilarName, Name, NO_NODE } from '@ineka/engine'

/**
 * Where something is in the game, as people and agents write it:
 *
 * - `Player`: the nodes with this name, or else the nodes with this trait
 * - `[Player]`: the nodes with this trait, whatever their name
 * - `#12` and `Ball#12`: one node, by its ID
 * - `"Big boss"`: a name with spaces or dots
 * - `Player.Transform.x`: a value. The trait can be left out when it is the one that found the node: `Enemy.speed`
 */
export interface Address {
  readonly name?: string
  readonly id?: NodeId
  /** What follows the node: a trait, a field, and keys inside of it. */
  readonly path: readonly string[]
}

/** An address that leads nowhere. The message says what was probably meant. */
export class AddressError extends Error {
  public override readonly name: string = 'AddressError'
}

const ADDRESS = /^@?(?:"([^"]+)"|([^\s."#@]+))?(?:#(\d+))?((?:\.[^\s.]+)*)$/

export function parseAddress(text: string): Address {
  const match = ADDRESS.exec(text.trim())
  const name = match?.[1] ?? match?.[2]
  if (!match || (name === undefined && match[3] === undefined))
    throw new AddressError(`"${text}" is not an address: write Player, #12, Ball#12, "Big boss" or Player.Transform.x`)
  return {
    name,
    id: match[3] === undefined ? undefined : Number(match[3]),
    path: match[4] ? match[4].slice(1).split('.') : [],
  }
}

/** The name of a node, or an empty text when it has none. */
export function getName(engine: Engine, id: NodeId): string {
  if (id === engine.rootNode)
    return 'Root'
  return engine.has(id, Name) ? String(engine.get(Name).data.value[id] ?? '') : ''
}

/** The address of a node: `Ball#12`. It works as long as the node is there. */
export function getAddress(engine: Engine, id: NodeId): string {
  const name = getName(engine, id)
  return `${/[\s."#@]/.test(name) ? `"${name.replaceAll('"', '')}"` : name}#${id}`
}

/** The traits in use, by name. */
export function getTraits(engine: Engine): Map<string, TraitInstance> {
  return new Map(Array.from(engine.traits, trait => [trait.def.name, trait]))
}

export function getNodeTraits(engine: Engine, id: NodeId): TraitInstance[] {
  return [...engine.traits].filter(trait => trait.hasNode(id))
}

/** The nodes that an address leads to, which can be none. Fails for a node that is gone, or a name nothing ever had. */
export function findNodes(engine: Engine, address: Address): NodeId[] {
  const { name, id } = address
  if (id !== undefined) {
    if (!engine.graph.isValid(id) || (name !== undefined && !isCalled(engine, id, name)))
      throw new AddressError(`${name ?? ''}#${id} does not exist, or has been destroyed`)
    return [id]
  }
  const only = getTraitOnly(name!)
  const found = only ? [] : findByName(engine, name!)
  if (found.length > 0)
    return found
  const trait = getTraits(engine).get(only ?? name!)
  return trait ? [...trait.activeNodes.subarray(0, trait.activeNodeCount)].sort((a, b) => a - b) : []
}

/** The trait of `[Player]`. */
function getTraitOnly(name: string): string | undefined {
  return /^\[(.+)\]$/.exec(name)?.[1]
}

/** Like {@link findNodes}, for when there has to be exactly one node. */
export function findNode(engine: Engine, address: Address): NodeId {
  const nodes = findNodes(engine, address)
  if (nodes.length === 1)
    return nodes[0]
  if (nodes.length > 1) {
    const some = nodes.slice(0, 5).map(id => getAddress(engine, id)).join(', ')
    throw new AddressError(`${nodes.length} nodes match ${address.name}: choose one, such as ${some}`)
  }
  throw new AddressError(explainMissing(engine, address.name!))
}

/** Why nothing has this name, with what was probably meant. */
export function explainMissing(engine: Engine, address: string): string {
  const name = getTraitOnly(address) ?? address
  const names = new Set(getTraits(engine).keys())
  for (const id of listNodeIds(engine))
    names.add(getName(engine, id))
  names.delete('')
  if (names.has(name))
    return `No node has the trait ${name} at the moment`
  const meant = findSimilarName(name, names)
  return `No node or trait is called ${name}${meant ? `: did you mean ${meant}?` : ''}`
}

export function listNodeIds(engine: Engine): NodeId[] {
  const ids: NodeId[] = []
  for (let id = 0; id < engine.graph.maxNodes; id++) {
    if (engine.graph.isValid(id))
      ids.push(id)
  }
  return ids
}

/** Where a value is stored. */
export interface Place {
  readonly id: NodeId
  readonly trait: TraitInstance
  readonly key: string
  /** The keys inside of the field, when it holds an object. */
  readonly rest: readonly string[]
}

/** Finds the field that an address leads to on a node. */
export function findPlace(engine: Engine, address: Address, id: NodeId): Place {
  const label = getAddress(engine, id)
  const traits = getNodeTraits(engine, id)
  const [first, ...others] = address.path

  let trait = traits.find(({ def }) => def.name === first)
  let [key, ...rest] = others
  if (!trait) {
    // `Enemy.speed`, when Enemy is the trait.
    const own = traits.find(({ def }) => def.name === address.name)
    if (own && hasField(own, first)) {
      trait = own
      key = first
      rest = others
    }
  }
  if (!trait) {
    const names = traits.map(({ def }) => def.name)
    const owner = traits.find(candidate => hasField(candidate, first))
    const meant = owner ? `${owner.def.name}.${first}` : findSimilarName(first, names)
    throw new AddressError(`${label} has no trait ${first}${meant ? `: did you mean ${meant}?` : ''} It has ${names.join(', ') || 'no traits'}`)
  }
  const fields = trait.def.columns.map(column => column.key)
  if (key === undefined)
    throw new AddressError(`${label}.${trait.def.name} is a trait: add one of its fields, ${fields.join(', ') || 'but it has none'}`)
  if (!fields.includes(key)) {
    const meant = findSimilarName(key, fields)
    throw new AddressError(`${trait.def.name} has no field ${key}${meant ? `: did you mean ${meant}?` : ''} It has ${fields.join(', ') || 'none'}`)
  }
  return { id, trait, key, rest }
}

function hasField(trait: TraitInstance, key: string): boolean {
  return trait.def.columns.some(column => column.key === key)
}

function isCalled(engine: Engine, id: NodeId, name: string): boolean {
  return getName(engine, id) === name || (getTraits(engine).get(name)?.hasNode(id) ?? false)
}

function findByName(engine: Engine, name: string): NodeId[] {
  if (name === 'Root')
    return [engine.rootNode]
  const names = engine.get(Name)
  const found: NodeId[] = []
  for (let i = 0; i < names.activeNodeCount; i++) {
    const id = names.activeNodes[i]
    if (id !== NO_NODE && names.data.value[id] === name)
      found.push(id)
  }
  return found.sort((a, b) => a - b)
}
