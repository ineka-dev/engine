import type { ToolResult } from './protocol'
import type { Tool } from './tools'

/** The versions that start with `initialize`, the newest first. */
const OLD_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
/** The one where each request stands on its own. */
const NEW_VERSION = '2026-07-28'
const META = 'io.modelcontextprotocol/'

interface Request {
  readonly jsonrpc: '2.0'
  /** Missing for a notification, which has no answer. */
  readonly id?: string | number | null
  readonly method?: string
  readonly params?: Record<string, any>
}

export interface McpServerOptions {
  readonly name: string
  readonly version: string
  /** What the agent should know before it uses the tools. */
  readonly instructions: string
  readonly tools: readonly Tool[]
  readonly call: (name: string, args: Record<string, unknown>) => Promise<ToolResult>
}

class RpcError extends Error {
  constructor(public readonly code: number, message: string, public readonly data?: unknown) {
    super(message)
  }
}

/** Answers the messages of the Model Context Protocol, whichever way they come. Gives null when there is nothing to answer. */
export function createMcpServer({ name, version, instructions, tools, call }: McpServerOptions): (message: unknown) => Promise<object | null> {
  const serverInfo = { name, version }
  const capabilities = { tools: {} }
  const list = tools.map(({ name: id, title, description, inputSchema, isReadOnly }) => ({
    name: id,
    title,
    description,
    inputSchema,
    // Nothing it does outlives the page.
    annotations: { title, readOnlyHint: isReadOnly, destructiveHint: false, openWorldHint: false },
  }))

  async function answer(method: string, params: Record<string, any>): Promise<object> {
    const requested = params._meta?.[`${META}protocolVersion`] as string | undefined
    if (requested !== undefined && requested !== NEW_VERSION)
      throw new RpcError(-32022, `The version ${requested} is not supported`, { supported: [NEW_VERSION], requested })
    const extra = requested && { resultType: 'complete', _meta: { [`${META}serverInfo`]: serverInfo } }
    const cache = requested && { ttlMs: 3_600_000, cacheScope: 'public' }

    switch (method) {
      case 'initialize': {
        const protocolVersion = OLD_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : OLD_VERSIONS[0]
        return { protocolVersion, capabilities, serverInfo, instructions }
      }
      case 'server/discover':
        return { resultType: 'complete', supportedVersions: [NEW_VERSION], capabilities, instructions, ttlMs: 3_600_000, cacheScope: 'public', _meta: { [`${META}serverInfo`]: serverInfo } }
      case 'ping':
        return {}
      case 'tools/list':
        return { ...extra, ...cache, tools: list }
      case 'tools/call': {
        if (!tools.some(tool => tool.name === params.name))
          throw new RpcError(-32602, `There is no tool ${params.name}`)
        return { ...extra, ...toContent(await run(params.name, params.arguments ?? {})) }
      }
    }
    throw new RpcError(-32601, `There is no method ${method}`)
  }

  /** What goes wrong in a tool is for the agent, which can do something about it. */
  async function run(tool: string, args: Record<string, unknown>): Promise<ToolResult> {
    try {
      return await call(tool, args)
    }
    catch (error) {
      return { isError: true, text: error instanceof Error ? error.message : String(error) }
    }
  }

  return async (message) => {
    const { id, method, params } = (message ?? {}) as Request
    if (typeof method !== 'string')
      return id === undefined ? { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'This is not a request' } } : null
    if (id === undefined)
      return null
    try {
      return { jsonrpc: '2.0', id, result: await answer(method, params ?? {}) }
    }
    catch (error) {
      const { code = -32603, message: text, data } = error as Partial<RpcError>
      return { jsonrpc: '2.0', id, error: { code, message: text ?? String(error), ...data !== undefined && { data } } }
    }
  }
}

function toContent({ text, image, isError }: ToolResult): object {
  return {
    content: [
      ...text ? [{ type: 'text', text }] : [],
      ...image ? [{ type: 'image', data: image.data, mimeType: image.mimeType }] : [],
    ],
    ...isError && { isError: true },
  }
}

/** Reads messages, one on each line, until the input ends. */
export async function serveLines(input: AsyncIterable<Uint8Array | string>, write: (line: string) => void, handle: (message: unknown) => Promise<object | null>): Promise<void> {
  const running = new Set<Promise<void>>()
  for await (const line of readLines(input)) {
    let message: unknown
    try {
      message = JSON.parse(line)
    }
    catch {
      write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'This is not JSON' } }))
      continue
    }
    // A long call must not hold the next ones.
    const task = handle(message).then((response) => {
      if (response)
        write(JSON.stringify(response))
    })
    running.add(task)
    void task.finally(() => running.delete(task))
  }
  await Promise.all(running)
}

export async function* readLines(input: AsyncIterable<Uint8Array | string>): AsyncGenerator<string> {
  const decoder = new TextDecoder()
  let rest = ''
  for await (const chunk of input) {
    rest += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true })
    const lines = rest.split('\n')
    rest = lines.pop()!
    yield* lines.filter(line => line.trim() !== '')
  }
  if (rest.trim() !== '')
    yield rest
}
