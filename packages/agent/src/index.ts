import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Plugin, ViteDevServer, WebSocketClient } from 'vite'
import type { CustomAgent } from './chat/agents'
import type { ChatChange, ChatRequest, PageInfo, ToolResult } from './protocol'
import { Buffer } from 'node:buffer'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { styleText } from 'node:util'
import { findAgents } from './chat/agents'
import { Chat } from './chat/chat'
import { describeTool } from './chat/claude'
import { checkSetup } from './init'
import { EVENTS } from './protocol'
import { ENDPOINT } from './server/call'
import { measureWithDebugger } from './server/debugger'
import { Pages } from './server/pages'
import { addProfiling } from './server/policy'
import { register } from './server/registry'
import { isLocalProgram, isTrustedPage } from './server/trust'
import { GAME_TOOLS } from './tools'

export type { CustomAgent } from './chat/agents'
export type { AgentLink } from './protocol'

export interface InekaAgentOptions {
  /**
   * The chat of `@ineka/editor`, which talks to a coding agent that is installed on this machine.
   * Set it to false to have no chat.
   * @default true
   */
  chat?: boolean
  /**
   * The agent of the chat: `claude`, `codex`, `gemini`, `opencode` or `copilot`, or the command of any other one
   * that speaks the Agent Client Protocol. By default, the first one that is installed.
   */
  agent?: string | CustomAgent
  /**
   * Whether to say what the project has not set up: the files of `npx ineka init` and the editor. It is said once,
   * in the terminal of the server, in the console of the page and in `game_status`.
   * @default true
   */
  hints?: boolean
}

const SCRIPT = '/@ineka/agent/page'
const MAX_BODY = 5_000_000

/**
 * A Vite plugin that connects coding agents to the running game. The game needs no code for it.
 *
 * It gives agents the MCP server and the commands of `npx ineka`, and `@ineka/editor` its chat.
 * It only exists in the development server, and only answers to this machine.
 *
 * @example
 * ```ts
 * // vite.config.ts
 * export default defineConfig({ plugins: [inekaAgent()] })
 * ```
 */
export function inekaAgent({ chat: hasChat = true, agent, hints: hasHints = true }: InekaAgentOptions = {}): Plugin {
  /** Proves that a page was served by this server to this machine. */
  const pageToken = randomBytes(24).toString('base64url')
  /** Proves that a program can read the files of this user. */
  const programToken = randomBytes(24).toString('base64url')
  let base = '/'

  return {
    name: 'ineka-agent',
    apply: 'serve',
    config: ({ server }, { isPreview }) => ({
      // Lets `game_performance` see which functions run. It costs nothing until then.
      ...!isPreview && { server: { headers: addProfiling(server?.headers) } },
      resolve: { dedupe: ['@ineka/engine'] },
      optimizeDeps: { exclude: ['@ineka/agent'] },
    }),
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: base.replace(/\/$/, '') + SCRIPT }, injectTo: 'head-prepend' }],
    resolveId: id => id === SCRIPT ? id : undefined,
    load(id) {
      if (id !== SCRIPT)
        return
      const page = fileURLToPath(new URL('./page.js', import.meta.url)).replaceAll('\\', '/')
      return `import { start } from ${JSON.stringify(`/@fs/${page.replace(/^\//, '')}`)}\nif (import.meta.hot) start(import.meta.hot, ${JSON.stringify(pageToken)})`
    },

    configureServer(server) {
      const pages = new Pages()
      const root = realpathSync(server.config.root)
      const trusted = new WeakSet<object>()
      const folder = join(root, 'node_modules', '.ineka')
      mkdirSync(folder, { recursive: true })

      const chat = new Chat({
        agents: hasChat ? findAgents(agent) : [],
        unavailable: hasChat ? null : 'The chat is turned off in the configuration of Vite.',
        cwd: root,
        mcp: { command: process.execPath, args: [fileURLToPath(new URL('./cli.js', import.meta.url)), 'mcp'], env: { INEKA_ROOT: root } },
        file: join(folder, 'chat.json'),
        broadcast: (change: ChatChange) => pages.clients.forEach(client => client.send(EVENTS.chatChange, change)),
        // Nobody plays a game that waits for an agent that is done.
        onIdle: () => pages.release(),
      })

      server.ws.on('connection', (socket, request) => {
        if (isTrustedPage(request, { needsOrigin: true }))
          trusted.add(socket)
      })
      const listen = <T extends { token: string }>(event: string, callback: (data: T, client: WebSocketClient) => void): void => {
        server.ws.on(event, (data: T, client: WebSocketClient) => {
          if (trusted.has(client.socket) && isSame(data?.token, pageToken))
            callback(data, client)
        })
      }
      listen<{ token: string, info: PageInfo }>(EVENTS.hello, ({ info }, client) => {
        const isNew = !pages.clients.includes(client)
        pages.update(client, info)
        if (!isNew)
          return
        client.send(EVENTS.chatChange, { type: 'state', state: chat.state } satisfies ChatChange)
        if (hasHints)
          client.send(EVENTS.hints, checkSetup(root))
      })
      listen<{ token: string, id: number, result: ToolResult }>(EVENTS.result, ({ id, result }, client) => pages.answer(client, id, result))
      listen<{ token: string, request: ChatRequest }>(EVENTS.chat, ({ request }) => chat.handle(request))
      server.ws.on('vite:client:disconnect', (_: unknown, client: WebSocketClient) => pages.remove(client))

      // Before Vite: the script holds the token.
      server.middlewares.use((request, response, next) => {
        const path = request.url ?? ''
        if (decode(path).includes(SCRIPT) && !isTrustedPage(request, { needsOrigin: false })) {
          response.setHeader('content-type', 'text/javascript')
          response.end('// The tools of Ineka only answer to the machine that runs the server, at http://localhost\n')
          return
        }
        if (!path.startsWith(ENDPOINT))
          return next()
        void answerProgram(request, response, programToken, {
          call: ({ name, args }) => {
            if (!GAME_TOOLS.some(tool => tool.name === name))
              throw new Error(`There is no tool ${name}`)
            if (name === 'game_performance' && args?.port !== undefined)
              return measureWithDebugger(pages, args.port, args, base)
            return pages.call(name, args ?? {})
          },
          permission: async ({ tool, input }) => ({ text: String(await askPermission(chat, tool, input, root)) }),
        })
      })

      if (hasHints) {
        // Under the addresses of the server, where it is seen.
        const { printUrls } = server
        server.printUrls = () => {
          printUrls.call(server)
          for (const hint of checkSetup(root))
            server.config.logger.info(`  ${styleText('yellow', '➜')}  ${styleText('bold', 'Ineka')}:   ${hint}`)
        }
      }

      const stopFollowing = followAddress(server, url => register({ url, token: programToken, pid: process.pid, root, startedAt: Date.now() }))
      const stop = (): void => {
        process.off('exit', stop)
        stopFollowing()
        chat.dispose()
        pages.dispose()
      }
      // The server is often stopped with its process.
      process.once('exit', stop)
      const { close } = server
      server.close = async () => {
        stop()
        await close.call(server)
      }
    },
  }
}

async function askPermission(chat: Chat, tool: string, input: Record<string, unknown>, root: string): Promise<boolean> {
  const { title, detail } = describeTool(tool, input, root)
  const answer = await chat.ask(title, detail, [
    { id: 'allow', label: 'Allow', isAllowed: true },
    { id: 'deny', label: 'Deny', isAllowed: false },
  ])
  return answer === 'allow'
}

async function answerProgram(request: IncomingMessage, response: ServerResponse, token: string, methods: Record<string, (body: any) => Promise<ToolResult>>): Promise<void> {
  const refuse = (status: number): void => {
    response.statusCode = status
    response.end()
  }
  if (!isLocalProgram(request) || !isSame(request.headers.authorization, `Bearer ${token}`))
    return refuse(403)
  const method = methods[request.url!.slice(ENDPOINT.length)]
  if (!method || request.method !== 'POST')
    return refuse(404)

  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of request) {
    length += (chunk as Buffer).length
    if (length > MAX_BODY)
      return refuse(413)
    chunks.push(chunk as Buffer)
  }
  let result: ToolResult
  try {
    result = await method(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  }
  catch (error) {
    result = { isError: true, text: (error as Error).message }
  }
  response.setHeader('content-type', 'application/json')
  response.end(JSON.stringify(result))
}

/** Calls a function with the address of the server once it listens. Returns a function that undoes it. */
function followAddress(server: ViteDevServer, onListen: (url: string) => () => void): () => void {
  const { httpServer } = server
  let undo: (() => void) | undefined
  const stop = (): void => {
    undo?.()
    undo = undefined
  }
  httpServer?.on('listening', () => {
    const { address, port } = httpServer.address() as AddressInfo
    const host = address === '::' || address === '0.0.0.0' ? 'localhost' : address.includes(':') ? `[${address}]` : address
    undo = onListen(`${server.config.server.https ? 'https' : 'http'}://${host}:${port}`)
  })
  return stop
}

/** As Vite reads it. */
function decode(path: string): string {
  try {
    return decodeURIComponent(path)
  }
  catch {
    return path
  }
}

function isSame(value: unknown, secret: string): boolean {
  if (typeof value !== 'string')
    return false
  const [a, b] = [Buffer.from(value), Buffer.from(secret)]
  return a.length === b.length && timingSafeEqual(a, b)
}
