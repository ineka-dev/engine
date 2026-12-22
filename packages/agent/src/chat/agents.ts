import type { AgentInfo } from '../protocol'
import type { Runner, RunnerOptions } from './runner'
import { accessSync, constants, statSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import process from 'node:process'
import { createAcpRunner } from './acp'
import { createClaudeRunner } from './claude'

export interface Agent extends AgentInfo {
  readonly command: string
  readonly create: (options: RunnerOptions) => Runner
}

/** An agent that speaks the Agent Client Protocol. */
export interface CustomAgent {
  readonly command: string
  readonly args?: readonly string[]
  readonly label?: string
}

function acp(id: string, label: string, command: string, args: readonly string[]): Agent {
  return { id, label, command, create: options => createAcpRunner({ ...options, command, args, label }) }
}

const KNOWN: readonly Agent[] = [
  { id: 'claude', label: 'Claude Code', command: 'claude', create: createClaudeRunner },
  acp('codex', 'Codex', 'codex-acp', []),
  acp('gemini', 'Gemini CLI', 'gemini', ['--acp']),
  acp('opencode', 'opencode', 'opencode', ['acp']),
  acp('copilot', 'Copilot CLI', 'copilot', ['--acp', '--stdio']),
]

/** The agents that can be used, the chosen one first. */
export function findAgents(choice?: string | CustomAgent): Agent[] {
  if (typeof choice === 'object')
    return [acp('custom', choice.label ?? choice.command, choice.command, choice.args ?? [])]
  if (choice !== undefined && !KNOWN.some(({ id }) => id === choice))
    throw new Error(`There is no agent "${choice}": use ${KNOWN.map(({ id }) => id).join(', ')}, or { command, args } for another one`)
  const installed = KNOWN.filter(({ command }) => isInstalled(command))
  return [...installed.filter(({ id }) => id === choice), ...installed.filter(({ id }) => id !== choice)]
}

function isInstalled(command: string): boolean {
  const extensions = process.platform === 'win32' ? ['.exe'] : ['']
  const folders = (process.env.PATH ?? '').split(delimiter).filter(folder => folder
    // VS Code puts a program there that only offers to install the real one.
    && !folder.includes('copilot-shim')
    // The programs of Windows, seen from WSL. They would not understand the paths, and it takes long to look at them.
    && !/^\/mnt\/[a-z]\//.test(folder))
  return folders.some(folder => extensions.some((extension) => {
    try {
      const file = join(folder, command + extension)
      accessSync(file, constants.X_OK)
      return statSync(file).isFile()
    }
    catch {
      return false
    }
  }))
}
