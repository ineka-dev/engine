import type { Engine } from './Engine'
import { findSimilarName } from './names'

/**
 * A functional system that hooks into the engine's step cycle.
 * @example
 * ```ts
 * const gravitySystem: SystemFunction = (engine, delta) => {
 *   // Update physics...
 * }
 * ```
 *
 * @param engine The engine instance running the system.
 * @param delta The time covered by this run, in seconds.
 */
export type SystemFunction = (engine: Engine, delta: number) => void

/**
 * When a system runs in a frame, in this order:
 *
 * 1. `input`: read the devices.
 * 2. `fixed-step`: game logic at a fixed rate. Runs zero, one or several times per frame.
 * 3. `step`: game logic that follows the frame rate.
 * 4. `transform`: world positions are computed from local ones.
 * 5. `render`: draw the result.
 *
 * `fixed-step` and `step` do not run while the engine is paused.
 */
export type SystemPhase = 'input' | 'fixed-step' | 'step' | 'transform' | 'render'

/** @internal */
export const SYSTEM_PHASES: readonly SystemPhase[] = ['input', 'fixed-step', 'step', 'transform', 'render']

/** A system registered in an engine. */
export interface System {
  readonly name: string
  readonly phase: SystemPhase
  readonly run: SystemFunction
  /** Set it to `false` to skip the system without removing it. */
  enabled: boolean
  /** @internal */
  readonly before: readonly string[]
  /** @internal */
  readonly after: readonly string[]
}

export interface SystemOptions {
  /** Shown in errors and in the editor. Defaults to the name of the function. */
  name?: string
  /**
   * The names of the systems of the same phase that must run after this one.
   * A system that does not exist, or not yet, is not a problem: a package can name an optional one.
   */
  before?: string | string[]
  /** The names of the systems of the same phase that must run before this one. */
  after?: string | string[]
}

/**
 * Orders systems by their `before` and `after`, and otherwise as they were added.
 * Returns the names that form a cycle when there is no such order.
 * @internal
 */
export function sortSystems(systems: readonly System[]): { sorted: System[], cycle: string[] } {
  const sorted: System[] = []
  let waiting = [...systems]
  while (waiting.length > 0) {
    const next = waiting.find(system => !waiting.some(other => other !== system
      && (system.after.includes(other.name) || other.before.includes(system.name))))
    if (!next)
      return { sorted, cycle: waiting.map(({ name }) => name) }
    sorted.push(next)
    waiting = waiting.filter(system => system !== next)
  }
  return { sorted, cycle: [] }
}

/**
 * What is probably wrong in the names that systems use to order themselves.
 * A name that looks like nothing known is fine: it can be the one of an optional package.
 * @internal
 */
export function findOrderMistakes(systems: readonly System[]): string[] {
  const mistakes = new Set<string>()
  for (const { name, phase, before, after } of systems) {
    const peers = systems.filter(other => other.phase === phase).map(other => other.name)
    for (const [word, names] of [['before', before], ['after', after]] as const) {
      for (const wanted of names) {
        if (peers.includes(wanted))
          continue
        const elsewhere = systems.find(other => other.name === wanted)
        const similar = findSimilarName(wanted, peers)
        if (elsewhere)
          mistakes.add(`System ${name} cannot run ${word} ${wanted}: it is in the ${phase} phase, and ${wanted} in the ${elsewhere.phase} phase`)
        else if (similar)
          mistakes.add(`System ${name} runs ${word} "${wanted}", which does not exist: did you mean "${similar}"?`)
      }
    }
  }
  return [...mistakes]
}

/** Receives how long each system took, in milliseconds. */
export type SystemProfiler = (system: System, duration: number) => void
