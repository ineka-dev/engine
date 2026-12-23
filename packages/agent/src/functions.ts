import type { Origin, Place } from './sources'
import { locate } from './sources'

/** A function as the browser names it, and where it starts in the file that was served. */
export interface ScriptFunction extends Partial<Place> {
  readonly name: string
}

/** What a profiler has seen. */
export interface Trace {
  readonly functions: readonly ScriptFunction[]
  /** Each one is a function, and the stack that called it. */
  readonly stacks: readonly { readonly function: number, readonly parent?: number }[]
  /** On the clock of the page, oldest first. There is no stack when no function was running, or when the browser has lost it. */
  readonly samples: readonly { readonly time: number, readonly stack?: number }[]
}

/** What the game did in the meantime. */
export interface Recording {
  /** On the clock of the page, like the rest. */
  readonly start: number
  readonly end: number
  /** When each system ran, on the clock of the page, oldest first. */
  readonly runs: readonly (readonly [start: number, end: number, system: string])[]
  readonly frameCount: number
}

/** The times are per frame, in milliseconds. */
export interface FunctionTiming {
  /** For a function without a name, the line where it starts. */
  name: string
  /** The package that it comes from. Without it, it is in the game. */
  package?: string
  /** The file and the line where it starts. The browser has functions of its own, which have none. */
  at?: string
  /** Without what it calls. */
  own?: number
  /** With what it calls. Not there when it is the same. */
  total?: number
  /** The system that has called it, or the part of the total for each one when there are several. */
  systems: string | Record<string, number>
  /** How many times it was seen, itself for its own time, or with what it calls. */
  samples: number
}

export interface FunctionsReport {
  /** The ones that work the most themselves. */
  byOwnTime: FunctionTiming[]
  /** Other ones that take long because of all that they call. */
  byTotalTime: FunctionTiming[]
  note: string
}

interface Entry {
  own: number
  ownSamples: number
  total: number
  samples: number
  readonly systems: Map<string, number>
  readonly callees: Map<number, number>
}

const MAX_OWN = 8
const MAX_TOTAL = 6
/** With fewer, it is chance. */
const MIN_SAMPLES = 5
/** Milliseconds per frame. */
const MIN_TIME = 0.05
/** A system with less than this part of a function is often the neighbor of the one that called it. */
const MIN_PART = 0.05
/** The function of the engine that calls each system. What is above it says nothing. */
const RUN_SYSTEM = '_runSystem'
const OUTSIDE = '(outside of the systems)'
const NO_TIMING = { time: 0, seen: 0, lost: 0 }

const round = (value: number): number => Math.round(value * 100) / 100

/** Says which functions take the time of a frame. */
export async function explainFunctions(trace: Trace, { start, end, runs, frameCount }: Recording, base: string): Promise<FunctionsReport> {
  const systems = new Map<string, { time: number, seen: number, lost: number }>()
  for (const [from, to, name] of runs) {
    const system = systems.get(name) ?? { ...NO_TIMING }
    systems.set(name, { ...system, time: system.time + to - from })
  }

  const samples = trace.samples.filter(({ time }) => time >= start && time <= end)
  const { getStack, plumbing } = readStacks(trace)
  const seen: { stack: readonly number[], system: string | undefined }[] = []
  let next = 0
  for (const { time, stack } of samples) {
    while (next < runs.length && runs[next][1] < time)
      next++
    const system = next < runs.length && runs[next][0] <= time ? runs[next][2] : undefined
    const found = stack === undefined ? undefined : getStack(stack)
    if (system !== undefined)
      systems.get(system)![found ? 'seen' : 'lost']++
    // At the edge of a system, the two clocks can disagree. The browser also works without the game.
    else if (!found || found.isInSystem || !found.functions.some(id => trace.functions[id].url))
      continue
    if (found)
      seen.push({ stack: found.functions, system })
  }

  // The engine knows exactly how long each system takes: the samples only have to share it out.
  const entries = new Map<number, Entry>()
  for (const { stack, system } of seen) {
    const { time, seen: count } = system === undefined ? { time: end - start, seen: samples.length } : systems.get(system)!
    addSample(entries, stack, system ?? OUTSIDE, time / count / frameCount)
  }

  const byOwnTime = [...entries].filter(([, { own, ownSamples }]) => ownSamples >= MIN_SAMPLES && own >= MIN_TIME).sort(([, a], [, b]) => b.own - a.own).slice(0, MAX_OWN)
  const byTotalTime = [...entries]
    .filter(([id, { total, samples }]) => samples >= MIN_SAMPLES && total >= MIN_TIME && !plumbing.has(id) && !byOwnTime.some(([other]) => other === id))
    // One that only passes the work to another one says less than the other one.
    .filter(([, { total, callees }]) => Math.max(0, ...callees.values()) < total * 0.9)
    .sort(([, a], [, b]) => b.total - a.total)
    .slice(0, MAX_TOTAL)

  const placed = [...byOwnTime, ...byTotalTime].map(([id]) => trace.functions[id]).filter((entry): entry is ScriptFunction & Place => entry.url !== undefined)
  const found = await locate(placed, base)
  const origins = new Map<ScriptFunction, Origin>(placed.map((entry, index) => [entry, found[index]]))
  const describe = ([id, { own, ownSamples, total, samples, systems }]: [number, Entry], hasOwn: boolean): FunctionTiming => {
    const { name } = trace.functions[id]
    const { at, text } = origins.get(trace.functions[id]) ?? {}
    // The last one: pnpm puts folders of packages in other ones.
    const [, owner] = at?.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/) ?? []
    const callers = [...systems].filter(([, time]) => time >= total * MIN_PART).sort(([, a], [, b]) => b - a)
    return {
      name: name || text || '(anonymous)',
      ...owner && { package: owner },
      ...at && { at },
      ...hasOwn && { own: round(own) },
      ...!(hasOwn && round(own) === round(total)) && { total: round(total) },
      systems: callers.length === 1 ? callers[0][0] : Object.fromEntries(callers.map(([system, time]) => [system, round(time)])),
      samples: hasOwn ? ownSamples : samples,
    }
  }
  return {
    byOwnTime: byOwnTime.map(entry => describe(entry, true)),
    byTotalTime: byTotalTime.map(entry => describe(entry, false)),
    note: getNote(seen.length, (end - start) / samples.length, systems, byOwnTime.length + byTotalTime.length === 0),
  }
}

/**
 * The functions of each stack, the one that runs first, without the ones of the engine that start a system.
 * `plumbing` has these ones, and the ones that are a system: they say no more than the time of the system.
 */
function readStacks({ functions, stacks }: Trace): { getStack: (id: number) => { functions: readonly number[], isInSystem: boolean }, plumbing: ReadonlySet<number> } {
  const plumbing = new Set<number>()
  const known = new Map<number, { functions: readonly number[], isInSystem: boolean }>()
  // A profiler can name the same function several times.
  const ids = new Map<string, number>()
  const unique = functions.map(({ name, url, line, column }, index) => {
    const key = `${name} ${url}:${line}:${column}`
    if (!ids.has(key))
      ids.set(key, index)
    return ids.get(key)!
  })

  const getStack = (id: number): { functions: readonly number[], isInSystem: boolean } => {
    let stack = known.get(id)
    if (!stack) {
      const all: number[] = []
      for (let current: number | undefined = id; current !== undefined; current = stacks[current].parent)
        all.push(unique[stacks[current].function])
      const start = all.findIndex(index => functions[index].name === RUN_SYSTEM)
      if (start > -1)
        all.slice(Math.max(0, start - 1)).forEach(index => plumbing.add(index))
      known.set(id, stack = { functions: start > 0 ? all.slice(0, start) : all, isInSystem: start > -1 })
    }
    return stack
  }
  return { getStack, plumbing }
}

function addSample(entries: Map<number, Entry>, stack: readonly number[], system: string, time: number): void {
  stack.forEach((id, depth) => {
    // One that calls itself is only counted once.
    if (stack.indexOf(id) !== depth)
      return
    let entry = entries.get(id)
    if (!entry)
      entries.set(id, entry = { own: 0, ownSamples: 0, total: 0, samples: 0, systems: new Map(), callees: new Map() })
    entry.total += time
    entry.samples++
    entry.systems.set(system, (entry.systems.get(system) ?? 0) + time)
    if (depth === 0) {
      entry.own += time
      entry.ownSamples++
    }
    else if (stack[depth - 1] !== id) {
      entry.callees.set(stack[depth - 1], (entry.callees.get(stack[depth - 1]) ?? 0) + time)
    }
  })
}

function getNote(count: number, interval: number, systems: ReadonlyMap<string, { seen: number, lost: number }>, isEmpty: boolean): string {
  const sentences = [`From ${count} samples, one each ${round(interval)} ms. A time from 10 samples can be off by a third, and one from 100 by a tenth: measure for longer to be sure.`]
  if (isEmpty)
    sentences.unshift(`No function was seen ${MIN_SAMPLES} times: none takes long.`)
  const lost = [...systems].filter(([, system]) => system.lost >= MIN_SAMPLES && system.lost > system.seen * 0.2).sort(([, a], [, b]) => b.lost - a.lost)
  if (lost.length > 0)
    sentences.push(`The browser did not name the function in ${lost.map(([name, { seen, lost }]) => `${lost} of the ${seen + lost} samples of ${name}`).join(', ')}, which is common in a tight loop: the functions that were seen got this time. With "port", nothing is lost.`)
  return sentences.join(' ')
}
