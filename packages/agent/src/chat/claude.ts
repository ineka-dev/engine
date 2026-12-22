import type { ChatMessage } from '../protocol'
import type { LineProcess } from './process'
import type { Runner, RunnerOptions } from './runner'
import { relative } from 'node:path'
import { TOOLS } from '../tools'
import { startLineProcess } from './process'
import { cut, formatMessage, getImages, INSTRUCTIONS } from './runner'

/** What the permission tool is called in the MCP server, see `cli.ts`. */
export const PERMISSION_TOOL = 'ask_developer'

/**
 * Runs the Claude Code that the developer has installed, with their own account and settings:
 * nothing here sees or handles a login.
 */
export function createClaudeRunner({ cwd, host, mcp, ...options }: RunnerOptions): Runner {
  let { session } = options
  let child: LineProcess | null = null
  let turn: { resolve: () => void, reject: (error: Error) => void } | null = null
  /** The answer being written, to tell the parts of a message apart. */
  let messageId = ''
  const written = new Set<string>()
  /** The calls that are shown. */
  const tools = new Set<string>()

  function finish(error?: Error): void {
    const current = turn
    turn = null
    if (error)
      current?.reject(error)
    else
      current?.resolve()
  }

  function onMessage(message: any): void {
    if (message.session_id && message.session_id !== session) {
      session = message.session_id
      host.saveSession(message.session_id)
    }
    // What a sub-agent does is told by the tool that started it.
    if (message.parent_tool_use_id)
      return

    if (message.type === 'stream_event') {
      const { event } = message
      if (event.type === 'message_start')
        messageId = event.message.id
      else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta')
        addText(`${messageId}-${event.index}`, event.delta.text)
    }
    else if (message.type === 'assistant') {
      for (const block of message.message.content) {
        if (block.type === 'tool_use') {
          // How it finds its own tools says nothing to the developer.
          if (block.name === 'ToolSearch')
            continue
          tools.add(block.id)
          host.setTool(block.id, { ...describeTool(block.name, block.input, cwd), status: 'running' })
        }
        // Some answers, such as the ones of commands, do not come in parts.
        else if (block.type === 'text' && ![...written].some(id => id.startsWith(`${message.message.id}-`))) {
          addText(`${message.message.id}-whole`, block.text)
        }
      }
    }
    else if (message.type === 'user' && Array.isArray(message.message?.content)) {
      for (const block of message.message.content) {
        if (block.type === 'tool_result' && tools.has(block.tool_use_id))
          host.setTool(block.tool_use_id, block.is_error ? { status: 'failed', detail: cut(toText(block.content)) } : { status: 'done' })
      }
    }
    else if (message.type === 'result') {
      if (message.is_error)
        finish(new Error(message.result || message.errors?.join('\n') || `Claude Code has stopped: ${message.subtype}`))
      else
        finish()
    }
  }

  function addText(id: string, text: string): void {
    written.add(id)
    host.addText(id, text)
  }

  function start(): LineProcess {
    const args = [
      '--print',
      ...['--input-format', 'stream-json'],
      ...['--output-format', 'stream-json'],
      '--verbose',
      '--include-partial-messages',
      ...['--append-system-prompt', INSTRUCTIONS],
      ...['--mcp-config', JSON.stringify({ mcpServers: { ineka: { type: 'stdio', command: mcp.command, args: [...mcp.args, '--permissions'], env: mcp.env } } })],
      ...['--permission-prompt-tool', `mcp__ineka__${PERMISSION_TOOL}`],
      // The game is only in memory. Questions are asked in the chat itself.
      '--allowedTools=mcp__ineka',
      '--disallowedTools=AskUserQuestion',
      ...session ? ['--resume', session] : [],
    ]
    return startLineProcess({
      command: 'claude',
      args,
      cwd,
      // The developer can take their time to answer a permission.
      env: { MCP_TOOL_TIMEOUT: String(24 * 3600 * 1000) },
      onMessage,
      onEnd: (reason) => {
        child = null
        finish(new Error(reason))
      },
    })
  }

  return {
    send(message: ChatMessage) {
      child ??= start()
      return new Promise<void>((resolve, reject) => {
        turn = { resolve, reject }
        child!.write({
          type: 'user',
          message: {
            role: 'user',
            content: [
              ...getImages(message).map(({ mimeType, data }) => ({ type: 'image', source: { type: 'base64', media_type: mimeType, data } })),
              { type: 'text', text: formatMessage(message) },
            ],
          },
        })
      })
    },
    cancel() {
      // The next message starts it again where it was.
      child?.kill()
      child = null
      finish()
    },
    dispose() {
      child?.kill()
      child = null
      finish()
    },
  }
}

/** A tool call in a few words. */
export function describeTool(name: string, input: Record<string, any> = {}, cwd: string): { title: string, detail?: string } {
  const path = input.file_path ?? input.path ?? input.notebook_path
  const file = typeof path === 'string' ? relative(cwd, path) || '.' : ''
  switch (name) {
    case 'Bash':
      return { title: input.description || 'Run a command', detail: cut(input.command ?? '') }
    case 'Edit':
      return { title: `Edit ${file}`, detail: cut(`${prefix('-', input.old_string)}\n${prefix('+', input.new_string)}`) }
    case 'Write':
      return { title: `Write ${file}`, detail: cut(input.content ?? '') }
    case 'Read':
      return { title: `Read ${file}` }
    case 'Grep':
    case 'Glob':
      return { title: `Search ${input.pattern ?? ''}`.trim() }
  }
  const own = TOOLS.find(tool => name === `mcp__ineka__${tool.name}`)
  const title = own?.title ?? name.replace(/^mcp__(.+?)__/, '$1: ')
  return { title: file ? `${title} ${file}` : title, detail: Object.keys(input).length > 0 ? cut(JSON.stringify(input, null, 2)) : undefined }
}

function prefix(sign: string, text: unknown): string {
  return String(text ?? '').split('\n').map(line => `${sign} ${line}`).join('\n')
}

function toText(content: unknown): string {
  if (typeof content === 'string')
    return content
  return Array.isArray(content) ? content.map(block => block.text ?? '').join('\n') : ''
}
