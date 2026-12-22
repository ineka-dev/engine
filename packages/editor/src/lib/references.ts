import type { ChatMessage, ChatReference } from '@ineka/agent/protocol'
import type { Command, Engine, NodeId, TraitInstance } from '@ineka/engine'
import type { Address } from '@ineka/test'
import type { LogEntry } from './logs'
import { findSimilarName, Name, Transform } from '@ineka/engine'
import { AddressError, describeNode, explainMissing, findNodes, findPlace, getAddress, getName, getNodeTraits, getTraits, parseAddress, readField, round, summarize, toJson } from '@ineka/test'
import { getUsage } from './commands'
import { formatValue } from './format'

/**
 * What a message can point at in the game, after an `@`:
 *
 * - `@Ball`, `@Ball#12`, `@"Big boss"`: nodes. `@Enemy` is also a trait, when no node has this name
 * - `@Player.Transform`, `@Player.Transform.x`: values
 * - `@selection`, `@logs`, `@screen`, `@scene`: the selected nodes, the console, a picture and a summary
 * - `@system:move`, `@command:win`
 */
export interface ReferenceSource {
  engine: Engine
  logs: readonly LogEntry[]
  selection: readonly NodeId[]
  commands: ReadonlyMap<string, Command>
}

/** A reference as it is written in a text. */
export interface TextReference {
  start: number
  end: number
  /** With its `@`. */
  label: string
}

/** What a reference leads to. */
export interface Target {
  kind: string
  /** The nodes to show in the game. */
  nodes: readonly NodeId[]
  /** What it is now, as JSON or as text. */
  read: () => string
}

export interface ReferenceSuggestion {
  label: string
  /** The current value, or what it is. */
  detail: string
  /** What replaces the text from the `@`. */
  insert: string
  nodes?: readonly NodeId[]
}

export interface ReferenceCompletion {
  /** Where the `@` is. */
  from: number
  suggestions: ReferenceSuggestion[]
}

/** The words that are not the name of a node. A node with such a name is reached with quotes. */
const KEYWORDS: Record<string, string> = {
  selection: 'The selected nodes',
  screen: 'A picture of the game',
  logs: 'The last messages of the console',
  scene: 'A summary of the whole game',
}

const MAX_NODES = 30
const MAX_LOGS = 50
const MAX_CONTENT = 20_000
const MAX_SUGGESTIONS = 50
/** From this many nodes, `@selection` is easier to read than their names. */
const MAX_NAMED = 4

const WORD = String.raw`[\p{L}\p{N}_$-]+`
const IS_WORD = new RegExp(`^${WORD}$`, 'u')
/** Not after a letter or a slash: that is the address of a person or of a package. */
const START = String.raw`(?<![\p{L}\p{N}_@/.])@`
const REFERENCE = new RegExp(`${START}(?:(?:system|command):(?:"[^"\\n]+"|${WORD})|(?:(?:"[^"\\n]+"|${WORD})(?:#\\d+)?|#\\d+)(?:\\.${WORD})*)(?!/)`, 'gu')
const UNFINISHED = new RegExp(String.raw`${START}("[^"\n]*|(?:"[^"\n]+"|[\p{L}\p{N}_$:-]*)(?:#\d*)?(?:\.[\p{L}\p{N}_$-]*)*)$`, 'u')

export function findReferences(text: string): TextReference[] {
  return Array.from(text.matchAll(REFERENCE), match => ({ start: match.index, end: match.index + match[0].length, label: match[0] }))
    // `@ineka/engine` is a package, whose name was cut to find something.
    .filter(({ end }) => !/^[\p{L}\p{N}_$-]*\//u.test(text.slice(end)))
}

/** A text and the references in it. The ones that are not known stay as text. */
export function splitReferences(text: string, find: (label: string) => ChatReference | undefined): (string | ChatReference)[] {
  const parts: (string | ChatReference)[] = []
  let last = 0
  for (const { start, end, label } of findReferences(text)) {
    const reference = find(label)
    if (!reference)
      continue
    parts.push(text.slice(last, start), reference)
    last = end
  }
  return [...parts, text.slice(last)].filter(part => part !== '')
}

/** What a reference leads to. Fails with an explanation when it leads nowhere. */
export function findTarget(label: string, source: ReferenceSource): Target {
  const { engine, selection } = source
  const text = label.slice(1)
  switch (text) {
    case 'screen': {
      const { view } = engine.context
      if (!view)
        throw new AddressError('This game draws nothing')
      return { kind: 'screen', nodes: [], read: () => `The picture of the game that comes with this message. The view is ${view.width} by ${view.height}.` }
    }
    case 'logs':
      return { kind: 'logs', nodes: [], read: () => writeLogs(source.logs) }
    case 'scene':
      return { kind: 'scene', nodes: [], read: () => write(summarize(engine)) }
  }
  const [, group, quoted, word] = /^(system|command):(?:"([^"]+)"|(.+))$/.exec(text) ?? []
  if (group)
    return group === 'system' ? findSystem(engine, quoted ?? word) : findCommand(source.commands, quoted ?? word)

  const { nodes, address } = findOwner(text, engine, selection)
  if (address.path.length > 0)
    return findValues(engine, address, nodes)
  const trait = getSoleTrait(engine, address)
  if (trait)
    return { kind: 'trait', nodes, read: () => write(describeTrait(engine, trait, nodes)) }
  return { kind: 'node', nodes, read: () => write(nodes.length === 1 ? describeNode(engine, nodes[0]) : describeNodes(engine, nodes)) }
}

/** The nodes that a sent reference was about, among the ones that are still there. */
export function findSentNodes({ label, content }: ChatReference, source: ReferenceSource): readonly NodeId[] {
  const { engine } = source
  try {
    // Something else may be selected by now.
    if (!label.startsWith('@selection'))
      return findTarget(label, source).nodes
    const { address, nodes = [], values = {} } = JSON.parse(content) as { address?: string, nodes?: { address: string }[], values?: object }
    const addresses = [address ?? [], nodes.map(node => node.address), Object.keys(values)].flat()
    return addresses.flatMap((text) => {
      try {
        return findNodes(engine, { ...parseAddress(text), path: [] })
      }
      catch {
        return []
      }
    })
  }
  catch {
    return []
  }
}

/** Why a reference leads nowhere, or null when it leads somewhere. */
export function explainReference(label: string, source: ReferenceSource): string | null {
  try {
    findTarget(label, source)
    return null
  }
  catch (error) {
    return (error as Error).message
  }
}

/** A message with what it points at, as it is now. What leads nowhere stays as plain text. */
export function buildMessage(text: string, source: ReferenceSource): ChatMessage {
  const references: ChatReference[] = []
  for (const label of new Set(findReferences(text).map(reference => reference.label))) {
    try {
      const { kind, read } = findTarget(label, source)
      const content = read()
      references.push({ label, kind, content: content.length > MAX_CONTENT ? `${content.slice(0, MAX_CONTENT)}… (cut)` : content })
    }
    catch {
      // The field of the message has already said it.
    }
  }
  return { text, references }
}

/** A message as text, for an agent that cannot see the game. */
export function writeMessage({ text, references }: ChatMessage): string {
  const parts = references.map(({ label, kind, content }) => {
    if (kind === 'screen')
      return `${label}: a picture, which is not in this text.`
    const language = /^[[{]/.test(content) ? 'json' : ''
    return `${label}:\n\`\`\`${language}\n${content}\n\`\`\``
  })
  return parts.length > 0 ? `${text}\n\nFrom the running game:\n\n${parts.join('\n\n')}` : text
}

/** The nodes an address is about, before its path. */
function findOwner(text: string, engine: Engine, selection: readonly NodeId[]): { address: Address, nodes: readonly NodeId[] } {
  const [first, ...path] = text.split('.')
  if (first === 'selection') {
    if (selection.length === 0)
      throw new AddressError('Nothing is selected')
    return { address: { path }, nodes: selection }
  }
  const address = parseAddress(text)
  const nodes = findNodes(engine, address)
  if (nodes.length === 0 && !getSoleTrait(engine, address))
    throw new AddressError(explainMissing(engine, address.name!))
  return { address, nodes }
}

/** The trait an address names, unless it is the name of a node. */
function getSoleTrait(engine: Engine, { name, id }: Address): TraitInstance | undefined {
  if (name === undefined || id !== undefined)
    return undefined
  const trait = getTraits(engine).get(name)
  const [node] = trait ? findNodes(engine, { name, path: [] }) : []
  return node === undefined || getName(engine, node) !== name ? trait : undefined
}

function findValues(engine: Engine, address: Address, nodes: readonly NodeId[]): Target {
  const values: [NodeId, string, unknown][] = []
  let failure: unknown = new AddressError(`No node has the trait ${address.name} at the moment`)
  for (const id of nodes) {
    try {
      values.push([id, ...readPath(engine, address, id)])
    }
    catch (error) {
      failure = error
    }
  }
  if (values.length === 0)
    throw failure

  const found = values.map(([id]) => id)
  const kind = getNodeTraits(engine, found[0]).some(({ def }) => address.path.length === 1 && def.name === address.path[0]) ? 'trait' : 'value'
  const read = (): string => {
    if (values.length === 1)
      return write({ address: values[0][1], value: toSafeJson(values[0][2]) ?? null })
    return write({ total: values.length, values: Object.fromEntries(values.slice(0, MAX_NODES).map(([, place, value]) => [place, toSafeJson(value) ?? null])) })
  }
  return { kind, nodes: found, read }
}

/** The full address of what a path leads to on a node, and what is there. */
function readPath(engine: Engine, address: Address, id: NodeId): [address: string, value: unknown] {
  const trait = getNodeTraits(engine, id).find(({ def }) => def.name === address.path[0])
  if (trait && address.path.length === 1)
    return [`${getAddress(engine, id)}.${trait.def.name}`, readTrait(engine, trait, id)]
  const place = findPlace(engine, address, id)
  const name = [place.trait.def.name, place.key, ...place.rest].join('.')
  const value = place.rest.reduce<unknown>((holder, key) => {
    const entry = getEntries(holder).find(([other]) => other === key)
    if (!entry)
      throw new AddressError(`${name} leads nowhere`)
    return entry[1]
  }, readField(engine, place.trait, place.key, id))
  return [`${getAddress(engine, id)}.${name}`, value]
}

function readTrait(engine: Engine, trait: TraitInstance, id: NodeId): Record<string, unknown> {
  return Object.fromEntries(trait.def.columns.map(({ key }) => [key, readField(engine, trait, key, id)]))
}

/** What is inside of a value. A getter is the code of the game: it is left out, as reading it could change something. */
function getEntries(value: unknown): [string, unknown][] {
  if (value instanceof Map)
    return Array.from(value, ([key, item]) => [String(key), item])
  if (typeof value !== 'object' || value === null)
    return []
  return Object.entries(Object.getOwnPropertyDescriptors(value))
    .filter(([key, descriptor]) => descriptor.enumerable && 'value' in descriptor && IS_WORD.test(key))
    .map(([key, descriptor]) => [key, descriptor.value])
}

/** A value as JSON, without running its getters. */
function toSafeJson(value: unknown): unknown {
  return toJson(copyData(value))
}

function copyData(value: unknown, depth: number = 0): unknown {
  // Deeper, it is only named.
  if (typeof value !== 'object' || value === null || depth > 4)
    return value
  if (Array.isArray(value))
    return value.map(item => copyData(item, depth + 1))
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null)
    return value
  const data = Object.entries(Object.getOwnPropertyDescriptors(value)).filter(([, descriptor]) => descriptor.enumerable && 'value' in descriptor)
  return Object.fromEntries(data.map(([key, descriptor]) => [key, copyData(descriptor.value, depth + 1)]))
}

/** A value on a line. */
function preview(value: unknown): string {
  const json = toSafeJson(value)
  // What cannot be written is described, such as `[Sprite]`.
  return typeof json === 'string' && typeof value !== 'string' ? json : formatValue(json, 1)
}

function describeNodes(engine: Engine, nodes: readonly NodeId[]): unknown {
  // First, as it also updates the positions.
  const example = describeNode(engine, nodes[0])
  const { worldX, worldY } = engine.get(Transform).data
  return {
    total: nodes.length,
    nodes: nodes.slice(0, MAX_NODES).map(id => ({
      address: getAddress(engine, id),
      ...engine.has(id, Transform) && { x: round(worldX[id]), y: round(worldY[id]) },
    })),
    example,
  }
}

function describeTrait(engine: Engine, { def }: TraitInstance, nodes: readonly NodeId[]): unknown {
  return {
    trait: def.name,
    fields: Object.fromEntries(def.columns.map(({ key, kind }) => [key, { kind, default: toJson(def.columns.find(column => column.key === key)!.default) }])),
    ...nodes.length > 0 && describeNodes(engine, nodes) as object,
  }
}

function findSystem(engine: Engine, name: string): Target {
  const systems = [...engine.systems]
  const system = systems.find(other => other.name === name)
  if (!system)
    throw new AddressError(explain('system', name, systems.map(other => other.name)))
  return {
    kind: 'system',
    nodes: [],
    read: () => write({
      system: name,
      phase: system.phase,
      isEnabled: system.enabled,
      orderInPhase: systems.filter(({ phase }) => phase === system.phase).map(other => other.name),
    }),
  }
}

function findCommand(commands: ReadonlyMap<string, Command>, name: string): Target {
  const command = commands.get(name)
  if (!command)
    throw new AddressError(explain('command', name, [...commands.keys()]))
  return { kind: 'command', nodes: [], read: () => write({ command: name, usage: command.usage ?? getUsage(command), description: command.description }) }
}

function explain(kind: string, name: string, names: string[]): string {
  const meant = findSimilarName(name, names)
  return `No ${kind} is called ${name}${meant ? `: did you mean ${meant}?` : ''}`
}

function writeLogs(logs: readonly LogEntry[]): string {
  const lines = logs.slice(-MAX_LOGS).map(({ time, level, text, count }) => `${time.toLocaleTimeString('en-GB')} ${level}: ${text}${count > 1 ? ` (×${count})` : ''}`)
  return lines.join('\n') || 'The console is empty.'
}

function write(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

/** How a name is written after an `@`. */
function quote(name: string): string {
  return IS_WORD.test(name) && !Object.hasOwn(KEYWORDS, name) ? name : `"${name}"`
}

/** The shortest reference to nodes, followed by a path such as `.Transform.x`. */
export function getReference(engine: Engine, ids: readonly NodeId[], path: string = ''): string {
  const name = ids.length > 0 ? getName(engine, ids[0]) : ''
  const isWritable = name !== '' && !/["\n]/.test(name)
  if (isWritable && ids.every(id => getName(engine, id) === name) && findNodes(engine, { name, path: [] }).length === ids.length)
    return `@${quote(name)}${path}`
  if (ids.length === 1)
    return `@${isWritable ? quote(name) : ''}#${ids[0]}${path}`
  return ids.length > MAX_NAMED ? `@selection${path}` : ids.map(id => getReference(engine, [id], path)).join(' ')
}

/** What the reference before the cursor can become, or null when there is none. */
export function completeReference(text: string, cursor: number, source: ReferenceSource): ReferenceCompletion | null {
  const match = UNFINISHED.exec(text.slice(0, cursor))
  if (!match)
    return null
  const query = match[1]
  const lastDot = query.lastIndexOf('.')
  const isInPath = lastDot > query.lastIndexOf('"')
  let word = query.replace(/^"|"$/g, '')
  let suggestions: ReferenceSuggestion[]
  if (isInPath) {
    word = query.slice(lastDot + 1)
    suggestions = getMembers(query.slice(0, lastDot), source)
  }
  else if (/^(?:"[^"]+"|[^"#]+)?#\d*$/.test(query)) {
    suggestions = getNumbered(source.engine, query.slice(0, query.lastIndexOf('#')).replaceAll('"', ''))
    word = query.slice(query.lastIndexOf('#'))
  }
  else {
    suggestions = getNames(source, word !== '')
  }
  return { from: match.index, suggestions: rank(suggestions, word).slice(0, MAX_SUGGESTIONS) }
}

/** The ones that start with a word, then the ones that contain it. */
function rank(suggestions: ReferenceSuggestion[], word: string): ReferenceSuggestion[] {
  const search = word.toLowerCase()
  const isStart = ({ label }: ReferenceSuggestion): boolean => label.toLowerCase().startsWith(search)
  return [
    ...suggestions.filter(isStart),
    ...suggestions.filter(suggestion => !isStart(suggestion) && suggestion.label.toLowerCase().includes(search)),
  ]
}

function getNames({ engine, selection, commands }: ReferenceSource, isSearch: boolean): ReferenceSuggestion[] {
  const names = new Map<string, NodeId[]>()
  const { activeNodes, activeNodeCount, data } = engine.get(Name)
  for (const id of activeNodes.subarray(0, activeNodeCount)) {
    const name = data.value[id]
    const ids = names.get(name)
    if (ids)
      ids.push(id)
    else if (typeof name === 'string' && name && !/["\n]/.test(name))
      names.set(name, [id])
  }
  const isUseful = (name: string): boolean => name === 'selection' ? selection.length > 0 : name !== 'screen' || engine.context.view !== undefined
  const suggestions: ReferenceSuggestion[] = [
    ...Object.keys(KEYWORDS).filter(isUseful).map(name => ({
      label: name,
      detail: name === 'selection' ? selection.length === 1 ? getAddress(engine, selection[0]) : `${selection.length} nodes` : KEYWORDS[name],
      insert: `@${name}`,
      nodes: name === 'selection' ? selection : undefined,
    })),
    ...Array.from(names, ([name, nodes]) => ({ label: name, detail: nodes.length > 1 ? `${nodes.length} nodes` : `#${nodes[0]}`, insert: `@${quote(name)}`, nodes })),
    ...[...engine.traits].filter(({ def }) => !names.has(def.name)).map(({ def, activeNodeCount: count }) => ({
      label: def.name,
      detail: count === 1 ? 'Trait of 1 node' : `Trait of ${count} nodes`,
      insert: `@${quote(def.name)}`,
    })),
  ]
  // They would push the nodes away before anything is typed.
  if (isSearch) {
    suggestions.push(
      ...[...engine.systems].map(({ name, phase, enabled }) => ({ label: `system:${name}`, detail: enabled ? phase : `${phase}, turned off`, insert: `@system:${quote(name)}` })),
      ...Array.from(commands.values(), command => ({ label: `command:${command.name}`, detail: command.description ?? '', insert: `@command:${quote(command.name)}` })),
    )
  }
  else {
    suggestions.push({ label: 'system:', detail: 'What runs on each frame', insert: '@system:' }, { label: 'command:', detail: 'What the console can run', insert: '@command:' })
  }
  return suggestions
}

/** The nodes of a name, or all of them, by their number. */
function getNumbered(engine: Engine, name: string): ReferenceSuggestion[] {
  let nodes: NodeId[] = []
  try {
    nodes = findNodes(engine, { name: name || 'Name', path: [] })
  }
  catch {}
  engine.updateWorldTransforms()
  const { worldX, worldY } = engine.get(Transform).data
  return nodes.map(id => ({
    label: `#${id}`,
    detail: [name ? '' : getName(engine, id), engine.has(id, Transform) ? `${Math.round(worldX[id])}, ${Math.round(worldY[id])}` : ''].filter(Boolean).join(' at '),
    insert: `@${name && quote(name)}#${id}`,
    nodes: [id],
  }))
}

/** The traits of nodes, the fields of a trait, or what is in a field. */
function getMembers(owner: string, { engine, selection }: ReferenceSource): ReferenceSuggestion[] {
  try {
    const { address, nodes } = findOwner(owner, engine, selection)
    const suggest = (label: string, detail: string): ReferenceSuggestion => ({ label, detail, insert: `@${owner}.${label}`, nodes })
    if (address.path.length > 0)
      return listFields(engine, nodes, address).map(([key, detail]) => suggest(key, detail))

    const sole = getSoleTrait(engine, address)
    // `Enemy.speed` is enough when Enemy is the trait.
    const own = sole ? listFields(engine, nodes, { path: [sole.def.name] }).map(([key, detail]) => suggest(key, detail)) : []
    const traits = nodes.length > 0 ? getNodeTraits(engine, nodes[0]) : []
    return [
      ...own,
      ...traits.filter(({ def }) => def !== Name && def !== sole?.def && IS_WORD.test(def.name)).map(({ def }) => suggest(def.name, def.columns.map(({ key }) => key).join(', ') || 'Marker')),
    ]
  }
  catch {
    return []
  }
}

/** The fields that all the nodes have in common, with their value when it is the same. */
function listFields(engine: Engine, nodes: readonly NodeId[], address: Address): [key: string, detail: string][] {
  const lists = nodes.slice(0, MAX_NODES).map((id) => {
    const [, value] = readPath(engine, address, id)
    return getEntries(value).map(([key, item]) => [key, preview(item)] as [string, string])
  })
  const [first = [], ...others] = lists
  return first.map(([key, detail]) => [key, others.every(list => list.some(([other, value]) => other === key && value === detail)) ? detail : 'Different values'])
}
