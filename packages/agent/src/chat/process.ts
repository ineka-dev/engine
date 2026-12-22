import type { ChildProcess } from 'node:child_process'
import { spawn } from 'node:child_process'
import process from 'node:process'
import { readLines } from '../mcp'

export interface LineProcess {
  readonly write: (message: unknown) => void
  readonly kill: () => void
}

interface LineProcessOptions {
  readonly command: string
  readonly args: readonly string[]
  readonly cwd: string
  readonly env?: Readonly<Record<string, string>>
  readonly onMessage: (message: any) => void
  /** Called once, when it ends by itself, with the end of what it wrote as errors. */
  readonly onEnd: (reason: string) => void
}

/** Starts a program that writes and reads JSON, one message on each line. */
export function startLineProcess({ command, args, cwd, env, onMessage, onEnd }: LineProcessOptions): LineProcess {
  const child: ChildProcess = spawn(command, args, { cwd, env: { ...cleanEnv(), ...env }, stdio: 'pipe', shell: false })
  let errors = ''
  let isOver = false
  const end = (reason: string): void => {
    if (isOver)
      return
    isOver = true
    onEnd(reason)
  }

  child.on('error', error => end((error as NodeJS.ErrnoException).code === 'ENOENT' ? `${command} is not installed` : error.message))
  child.stderr!.on('data', (chunk) => {
    errors = (errors + chunk).slice(-2000)
  })
  // Writing to a program that has just ended.
  child.stdin!.on('error', () => {})
  child.on('close', code => end(errors.trim() || `${command} has stopped (${code ?? 'killed'})`))

  void (async () => {
    for await (const line of readLines(child.stdout!)) {
      let message: unknown
      try {
        message = JSON.parse(line)
      }
      catch {
        // Some programs also write plain text there.
        continue
      }
      if (!isOver)
        onMessage(message)
    }
  })().catch(error => end(String(error)))

  return {
    write(message) {
      if (!isOver)
        child.stdin!.write(`${JSON.stringify(message)}\n`)
    },
    kill() {
      isOver = true
      child.stdin!.end()
      child.kill()
    },
  }
}

/** A development server started by an agent must not look like that agent to the one of the chat. */
function cleanEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== 'CLAUDECODE' && !name.startsWith('CLAUDE_CODE_')))
}
