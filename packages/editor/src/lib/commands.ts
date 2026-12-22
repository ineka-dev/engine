import type { Engine } from '@ineka/engine'
import { getSignature } from './signature'

export interface CommandOptions {
  /** What the command does, in a few words. The palette lists it under this text. */
  description?: string
  /**
   * The group of the command in the palette.
   * @default 'Game'
   */
  group?: string
}

export interface Command extends CommandOptions {
  readonly name: string
  readonly run: (...args: any[]) => unknown
}

const registries = new WeakMap<Engine, Map<string, Command>>()

/** Names that the console gives to something else. */
const TAKEN_NAMES = new Set(['engine', 'node', 'nodes', '$_'])

/** The commands added to a game, by name. */
export function getAddedCommands(engine: Engine): Map<string, Command> {
  let commands = registries.get(engine)
  if (!commands)
    registries.set(engine, commands = new Map())
  return commands
}

/**
 * Adds a command to the console and to the command palette of the editor.
 * In a scene or a plugin, it is removed with it.
 *
 * Production builds replace this function with an empty one: the command is not in the released game.
 *
 * @param engine - The engine of the game.
 * @param name - How it is called in the console: `spawnBall(3)`.
 * @param run - What it does. The palette runs it at once, or opens the console when it needs arguments.
 * @param options - How the palette shows it.
 * @returns A function that removes the command.
 *
 * @example
 * ```ts
 * addCommand(engine, 'win', () => loadLevel(2), { description: 'Win the level' })
 * addCommand(engine, 'spawnBall', (count = 1) => { ... })
 * ```
 */
export function addCommand(engine: Engine, name: string, run: (...args: any[]) => unknown, options: CommandOptions = {}): () => void {
  if (!isCallableName(name))
    throw new TypeError(`"${name}" cannot be the name of a command: the console has to be able to call it, as in spawnBall()`)

  const commands = getAddedCommands(engine)
  const command: Command = { ...options, name, run }
  commands.set(name, command)
  const remove = (): void => {
    // Another one may have taken the name since.
    if (commands.get(name) === command)
      commands.delete(name)
  }
  engine.onUninstall(remove)
  return remove
}

function isCallableName(name: string): boolean {
  if (!/^[a-z_$][\w$]*$/i.test(name) || TAKEN_NAMES.has(name))
    return false
  try {
    // Refuses the words of the language, such as `delete`.
    // eslint-disable-next-line no-new-func
    void new Function(`var ${name}`)
    return true
  }
  catch {
    return false
  }
}

/** The text of a command in the palette. */
export function getCommandLabel({ name, description }: Command): string {
  return description || getWords(name)
}

/** The words of a name: "spawnBall" gives "Spawn ball". */
export function getWords(name: string): string {
  const words = name.replace(/[_$]+/g, ' ').replace(/([a-z\d])([A-Z])/g, (_, before: string, after: string) => `${before} ${after.toLowerCase()}`).trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Whether the command cannot run without being given something. */
export function needsArguments({ run }: Command): boolean {
  return run.length > 0
}

/** How to call the command: "spawnBall(count = 1)". */
export function getUsage({ name, run }: Command): string {
  return `${name}${getSignature(run) ?? '()'}`
}
