import type { Engine, NodeId } from '@ineka/engine'
import { NO_NODE, Transform } from '@ineka/engine'
import { explainMissing, findNodes, getAddress, getName, getNodeTraits, listNodeIds, parseAddress } from './address'
import { parseCondition, parseOperand } from './condition'
import { readField, round, toJson } from './values'

/** How many names or nodes are listed before the rest is only counted. */
const MAX_LISTED = 30

/** Everything about one node. */
export interface NodeDescription {
  address: string
  parent: string | null
  /** The children, or how many there are of each name when they are many. */
  children?: string[] | Record<string, number>
  /** Where it is in the world. */
  world?: { x: number, y: number }
  /** What it covers on the screen of the game, when it is drawn. */
  onScreen?: { x: number, y: number, width: number, height: number, isVisible: boolean }
  /** The values of each trait. */
  traits: Record<string, Record<string, unknown>>
  /** What it touches, with the direction in which it is pushed away: `y: -1` for a node that stands on the other. */
  touching?: { node: string, normal: { x: number, y: number }, isSensor?: true }[]
}

export interface NodeListItem {
  address: string
  x?: number
  y?: number
  /** The traits that the other nodes of the list do not all have. */
  traits?: string[]
  /** The ones that were asked for. Null when the node does not have the trait. */
  values?: Record<string, unknown>
}

export interface NodeList {
  /** How many nodes match, also the ones that are not listed. */
  total: number
  /** The traits that all the listed nodes have. */
  allHave: string[]
  nodes: NodeListItem[]
  /** Where to go on from, when there are more. */
  nextOffset?: number
}

export interface ListOptions {
  /** A name or a trait. Without it, all the nodes. */
  target?: string
  /** A condition on each node, such as `Health.value < 10`. */
  where?: string
  /** The values to give for each node, such as `Velocity.x`. */
  fields?: readonly string[]
  limit?: number
  offset?: number
}

export interface GameSummary {
  scene: string | null
  /** The scene that is loading. */
  loading?: string
  /** `running` follows the clock, `held` only moves when a tool asks for it. */
  state: 'running' | 'held' | 'paused'
  speed: number
  view?: { width: number, height: number }
  /** How many nodes have each name. */
  nodes: Record<string, number>
  nodeCount: number
  /** How many nodes have each trait. */
  traits: Record<string, number>
  /** By phase, in the order they run. */
  systems: Record<string, string[]>
  /** The controls of each action of `@ineka/actions`. */
  actions?: Record<string, unknown>
  /** The devices that can be simulated. */
  devices: string[]
  /** How to call each command, with what it does. */
  commands: string[]
  problems: string[]
}

export function describeNode(engine: Engine, id: NodeId): NodeDescription {
  const { graph } = engine
  const parent = graph.parent[id]
  const description: NodeDescription = {
    address: getAddress(engine, id),
    parent: parent === NO_NODE ? null : getAddress(engine, parent),
    traits: {},
  }

  const children: NodeId[] = []
  for (let child = graph.firstChild[id]; child !== NO_NODE; child = graph.nextSibling[child])
    children.push(child)
  if (children.length > 0)
    description.children = children.length > MAX_LISTED ? countNames(engine, children) : children.map(child => getAddress(engine, child))

  if (engine.has(id, Transform)) {
    engine.updateWorldTransforms()
    const { worldX, worldY } = engine.get(Transform).data
    description.world = { x: round(worldX[id]), y: round(worldY[id]) }
  }
  const { view } = engine.context
  const bounds = view?.getBounds(id)
  if (view && bounds) {
    const { x, y, width, height } = bounds
    description.onScreen = {
      x: round(x),
      y: round(y),
      width: round(width),
      height: round(height),
      isVisible: x < view.width && y < view.height && x + width > 0 && y + height > 0,
    }
  }

  for (const trait of getNodeTraits(engine, id))
    description.traits[trait.def.name] = Object.fromEntries(trait.def.columns.map(({ key }) => [key, toJson(readField(engine, trait, key, id))]))

  const pairs = getCollision(engine)?.getContacts(id)?.filter(pair => !pair.isEnded) ?? []
  if (pairs.length > 0) {
    description.touching = pairs.slice(0, MAX_LISTED).map(({ a, b, normalX, normalY, isSensor }) => {
      const sign = a === id ? 1 : -1
      // Without `-0`.
      const normal = { x: round(normalX * sign) + 0, y: round(normalY * sign) + 0 }
      return { node: getAddress(engine, a === id ? b : a), normal, ...isSensor && { isSensor: true as const } }
    })
  }
  return description
}

export function listNodes(engine: Engine, { target, where, fields = [], limit = MAX_LISTED, offset = 0 }: ListOptions = {}): NodeList {
  let ids: NodeId[]
  if (target) {
    const address = parseAddress(target)
    ids = findNodes(engine, address)
    if (ids.length === 0)
      throw new Error(explainMissing(engine, address.name!))
  }
  else {
    ids = listNodeIds(engine)
  }
  if (where) {
    const matches = parseCondition(engine, where, true)
    ids = ids.filter(matches)
  }

  // The engine only does it once per frame, and a value may have been changed since.
  engine.updateWorldTransforms()
  const { data } = engine.get(Transform)
  const listed = ids.slice(offset, offset + limit)
  const traits = listed.map(id => getNodeTraits(engine, id).map(({ def }) => def.name).filter(name => name !== 'Name'))
  const allHave = (traits[0] ?? []).filter(name => traits.every(names => names.includes(name)))
  const readFields = fields.map(field => parseOperand(engine, field, true))
  const nodes = listed.map((id, index): NodeListItem => {
    const own = traits[index].filter(name => !allHave.includes(name))
    return {
      address: getAddress(engine, id),
      ...engine.has(id, Transform) && { x: round(data.worldX[id]), y: round(data.worldY[id]) },
      ...own.length > 0 && { traits: own },
      ...fields.length > 0 && { values: Object.fromEntries(fields.map((field, i) => [field, toJson(readFields[i](id)) ?? null])) },
    }
  })
  const end = offset + nodes.length
  return { total: ids.length, allHave, nodes, ...end < ids.length && { nextOffset: end } }
}

export function summarize(engine: Engine, isHeld: boolean = false): GameSummary {
  const ids = listNodeIds(engine)
  const { view, scenes, actions } = getContext(engine)
  const systems: Record<string, string[]> = {}
  for (const { name, phase, enabled } of engine.systems)
    (systems[phase] ??= []).push(enabled ? name : `${name} (turned off)`)

  return {
    scene: scenes?.current ?? null,
    ...scenes?.pending && { loading: scenes.pending },
    state: engine.isPaused ? 'paused' : isHeld ? 'held' : 'running',
    speed: engine.time.scale,
    ...view && { view: { width: view.width, height: view.height } },
    nodes: countNames(engine, ids),
    nodeCount: ids.length,
    traits: Object.fromEntries([...engine.traits].filter(trait => trait.activeNodeCount > 0).map(({ def, activeNodeCount }) => [def.name, activeNodeCount])),
    systems,
    ...actions && { actions: Object.fromEntries(actions.describe().map(({ name, isEnabled, bindings }) => [isEnabled ? name : `${name} (disabled)`, bindings])) },
    devices: [...engine.inputs].filter(([, device]) => device.simulate).map(([id]) => id),
    commands: Array.from(engine.commands.values(), ({ name, usage, description }) => [usage ?? `${name}()`, description].filter(Boolean).join(': ')),
    problems: findProblems(engine),
  }
}

/** How many nodes have each name, the most frequent first. */
function countNames(engine: Engine, ids: readonly NodeId[]): Record<string, number> {
  const counts = new Map<string, number>()
  for (const id of ids) {
    const name = getName(engine, id) || '(no name)'
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const sorted = [...counts].sort((a, b) => b[1] - a[1])
  const listed = Object.fromEntries(sorted.slice(0, MAX_LISTED))
  if (sorted.length > MAX_LISTED)
    listed[`… ${sorted.length - MAX_LISTED} more names`] = sorted.slice(MAX_LISTED).reduce((sum, [, count]) => sum + count, 0)
  return listed
}

/** The plugins that draw: tests have none. */
const RENDERERS = ['pixi', 'three']

/** The mistakes that make no noise: the game runs, but not as it was meant to. */
export function findProblems(engine: Engine): string[] {
  const problems: string[] = []
  for (const trait of engine.traits) {
    const { def, activeNodeCount } = trait
    if (activeNodeCount === 0)
      continue
    const nodes = trait.activeNodes.subarray(0, activeNodeCount)
    // Tests have no renderer: that is not a mistake.
    if (def.plugin && !engine.hasPlugin(def.plugin) && (!RENDERERS.includes(def.plugin) || engine.context.view))
      problems.push(`${countOf(activeNodeCount)} ${def.name}, which does nothing without the plugin ${def.plugin}: install it with engine.use`)

    for (const { key, kind } of def.columns) {
      if (kind !== 'number')
        continue
      const broken = nodes.filter(id => Number.isNaN(trait.data[key][id]))
      if (broken.length > 0)
        problems.push(`${getAddress(engine, broken[0])}.${def.name}.${key} is NaN${broken.length > 1 ? `, and so are ${broken.length - 1} others` : ''}`)
    }
  }

  // The physics solves the contacts of the nodes that are still there.
  const steps = engine.systems.filter(({ phase, enabled }) => phase === 'fixed-step' && enabled).map(({ name }) => name)
  const between = steps.includes('physics') ? steps.slice(steps.indexOf('collision') + 1, steps.indexOf('physics')) : []
  if (steps.includes('collision') && between.length > 0)
    problems.push(`${between.join(', ')} runs between collision and physics: if it destroys a node or removes its Collider, nothing bounces on it. Add it with after: 'physics'`)
  return problems
}

function countOf(nodes: number): string {
  return nodes === 1 ? '1 node has' : `${nodes} nodes have`
}

/** What the optional packages leave in the context, as far as it is used here. They are not dependencies. */
interface OptionalContext {
  scenes?: { current: string | null, pending: string | null, restart: () => Promise<boolean> }
  actions?: { describe: () => ActionInfo[] }
  collision?: { getContacts: (id: NodeId) => readonly { a: NodeId, b: NodeId, normalX: number, normalY: number, isSensor: boolean, isEnded: boolean }[] | undefined }
}

export interface ActionInfo {
  name: string
  isEnabled: boolean
  bindings: readonly string[] | Readonly<Record<string, readonly string[] | undefined>>
}

export function getContext(engine: Engine): OptionalContext & Pick<Engine['context'], 'view'> {
  return engine.context as OptionalContext
}

function getCollision(engine: Engine): OptionalContext['collision'] {
  return getContext(engine).collision
}
