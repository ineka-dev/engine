import type { ChatMessage } from '../protocol'
import type { LineProcess } from './process'
import type { Runner, RunnerOptions } from './runner'
import { startLineProcess } from './process'
import { cut, formatMessage, getImages, INSTRUCTIONS } from './runner'

const VERSION = 1

interface AcpOptions extends RunnerOptions {
  readonly command: string
  readonly args: readonly string[]
  readonly label: string
}

/** Runs any agent that speaks the Agent Client Protocol: https://agentclientprotocol.com */
export function createAcpRunner({ command, args, label, cwd, host, mcp, ...options }: AcpOptions): Runner {
  let { session } = options
  let child: LineProcess | null = null
  let ready: Promise<void> | null = null
  let nextId = 1
  const calls = new Map<number, { resolve: (result: any) => void, reject: (error: Error) => void }>()
  let canSeeImages = false
  /** Whether the agent has been told where it is. */
  let isIntroduced = false
  /** Counts the parts of the answer: a text after a tool is a new one. */
  let part = 0
  let isWriting = false
  /** While a conversation is loaded, the agent tells it all again. */
  let isReplaying = false

  function call(method: string, params: object): Promise<any> {
    const id = nextId++
    return new Promise((resolve, reject) => {
      calls.set(id, { resolve, reject })
      child!.write({ jsonrpc: '2.0', id, method, params })
    })
  }

  async function onMessage(message: any): Promise<void> {
    if (message.method === undefined) {
      const pending = calls.get(message.id)
      calls.delete(message.id)
      if (message.error)
        pending?.reject(new Error(message.error.data?.message ?? message.error.message))
      else
        pending?.resolve(message.result)
      return
    }
    if (message.method === 'session/update') {
      if (!isReplaying)
        update(message.params.update)
      return
    }
    if (message.id === undefined)
      return
    if (message.method === 'session/request_permission') {
      const { toolCall, options: choices } = message.params
      const id = await host.ask(toolCall.title ?? 'Use a tool', describeContent(toolCall), choices.map((option: any) => ({ id: option.optionId, label: option.name, isAllowed: option.kind.startsWith('allow') })))
      child?.write({ jsonrpc: '2.0', id: message.id, result: { outcome: id === null ? { outcome: 'cancelled' } : { outcome: 'selected', optionId: id } } })
      return
    }
    child?.write({ jsonrpc: '2.0', id: message.id, error: { code: -32601, message: `${message.method} is not supported` } })
  }

  function update(change: any): void {
    if (change.sessionUpdate === 'agent_message_chunk') {
      if (change.content?.type !== 'text')
        return
      if (!isWriting)
        part++
      isWriting = true
      host.addText(`acp-${part}`, change.content.text)
    }
    else if (change.sessionUpdate === 'tool_call' || change.sessionUpdate === 'tool_call_update') {
      isWriting = false
      const status = ({ completed: 'done', failed: 'failed' } as const)[change.status as string] ?? (change.sessionUpdate === 'tool_call' || change.status ? 'running' : undefined)
      host.setTool(change.toolCallId, { title: change.title ?? undefined, status, detail: describeContent(change) })
    }
  }

  async function start(): Promise<void> {
    child = startLineProcess({
      command,
      args,
      cwd,
      onMessage: message => void onMessage(message),
      onEnd: (reason) => {
        stop(new Error(reason))
      },
    })
    const { protocolVersion, agentCapabilities, authMethods } = await call('initialize', {
      protocolVersion: VERSION,
      // It reads and writes the files by itself.
      clientCapabilities: {},
      clientInfo: { name: 'ineka', title: 'Ineka', version: '1' },
    })
    if (protocolVersion !== VERSION)
      throw new Error(`${label} speaks another version of the Agent Client Protocol (${protocolVersion}): update it, or update @ineka/agent`)
    canSeeImages = agentCapabilities?.promptCapabilities?.image ?? false

    const place = { cwd, mcpServers: [{ name: 'ineka', command: mcp.command, args: mcp.args, env: Object.entries(mcp.env).map(([name, value]) => ({ name, value })) }] }
    try {
      if (session && agentCapabilities?.loadSession) {
        isReplaying = true
        await call('session/load', { ...place, sessionId: session })
        isIntroduced = true
        return
      }
    }
    catch {
      // It is too old: the agent starts without it.
      host.notify('info', `${label} does not remember the conversation so far.`)
    }
    finally {
      isReplaying = false
    }
    try {
      const { sessionId } = await call('session/new', place)
      session = sessionId
      host.saveSession(sessionId)
    }
    catch (error) {
      const isLoggedOut = authMethods?.length > 0 && /auth|log ?in|sign ?in|credential/i.test((error as Error).message)
      throw isLoggedOut ? new Error(`${(error as Error).message}\n\nStart ${command} in a terminal to sign in, then try again.`) : error
    }
  }

  function stop(error: Error | null): void {
    child?.kill()
    child = null
    ready = null
    for (const { resolve, reject } of calls.values()) {
      if (error)
        reject(error)
      else
        resolve({ stopReason: 'cancelled' })
    }
    calls.clear()
  }

  return {
    async send(message: ChatMessage) {
      ready ??= start()
      try {
        await ready
      }
      catch (error) {
        stop(null)
        throw error
      }
      const images = getImages(message)
      if (images.length > 0 && !canSeeImages)
        host.notify('info', `${label} cannot see pictures: it was sent without them.`)
      const text = formatMessage(message)
      isWriting = false
      const prompt = [
        { type: 'text', text: isIntroduced ? text : `${INSTRUCTIONS}\n\n---\n\n${text}` },
        ...canSeeImages ? images.map(({ mimeType, data }) => ({ type: 'image', mimeType, data })) : [],
      ]
      isIntroduced = true
      const { stopReason } = await call('session/prompt', { sessionId: session, prompt })
      if (stopReason === 'refusal')
        host.notify('info', `${label} did not want to answer this.`)
      else if (stopReason === 'max_tokens' || stopReason === 'max_turn_requests')
        host.notify('info', `${label} stopped before the end: it reached its limit. Ask it to go on.`)
    },
    cancel() {
      child?.write({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId: session } })
    },
    dispose: () => stop(null),
  }
}

function describeContent({ content, rawInput }: any): string | undefined {
  const parts = (content ?? []).flatMap((item: any) => {
    if (item.type === 'diff')
      return [`${item.path}\n${item.oldText ? item.oldText.split('\n').map((line: string) => `- ${line}`).join('\n') : ''}\n${item.newText.split('\n').map((line: string) => `+ ${line}`).join('\n')}`]
    return item.type === 'content' && item.content.type === 'text' ? [item.content.text] : []
  })
  if (parts.length > 0)
    return cut(parts.join('\n'))
  return rawInput && Object.keys(rawInput).length > 0 ? cut(JSON.stringify(rawInput, null, 2)) : undefined
}
