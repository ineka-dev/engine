import type { IncomingMessage } from 'node:http'
import type { RunningServer } from '../src/server/registry'
import type { Tool } from '../src/tools'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { askDocs, searchDocs, splitSections } from '../src/docs'
import { addBlock, addServer, checkSetup, getNextSteps, init } from '../src/init'
import { createMcpServer, readLines, serveLines } from '../src/mcp'
import { EVENTS } from '../src/protocol'
import { Pages } from '../src/server/pages'
import { findServer } from '../src/server/registry'
import { isLocalProgram, isTrustedPage } from '../src/server/trust'
import { GAME_TOOLS } from '../src/tools'

function request(headers: Record<string, string>, remoteAddress = '127.0.0.1'): IncomingMessage {
  return { headers: { host: 'localhost:3000', ...headers }, socket: { remoteAddress } } as unknown as IncomingMessage
}

it('trusts only its own pages, on this machine', () => {
  const isTrusted = (headers: Record<string, string>, address?: string): boolean => isTrustedPage(request(headers, address), { needsOrigin: true })
  const origin = 'http://localhost:3000'
  expect(isTrusted({ origin })).toBe(true)
  expect(isTrusted({ origin }, '::1')).toBe(true)
  expect(isTrusted({ origin }, '::ffff:127.0.0.1')).toBe(true)
  expect(isTrusted({ origin: 'http://[::1]:3000', host: '[::1]:3000' }, '::1')).toBe(true)

  expect(isTrusted({})).toBe(false)
  expect(isTrusted({ origin: 'null' })).toBe(false)
  expect(isTrusted({ origin }, '192.168.1.20')).toBe(false)
  // Another website, and another server of this machine.
  expect(isTrusted({ origin: 'https://evil.com' })).toBe(false)
  expect(isTrusted({ origin: 'http://localhost:4000' })).toBe(false)
  // A name that points to this machine.
  expect(isTrusted({ origin: 'http://evil.com:3000', host: 'evil.com:3000' })).toBe(false)
  expect(isTrusted({ origin: 'http://127.0.0.1.evil.com', host: '127.0.0.1.evil.com' })).toBe(false)
  // A tunnel.
  expect(isTrusted({ origin, 'x-forwarded-for': '1.2.3.4' })).toBe(false)
  expect(isTrustedPage(request({ 'sec-fetch-site': 'cross-site' }), { needsOrigin: false })).toBe(false)
  expect(isTrustedPage(request({ 'sec-fetch-site': 'same-origin' }), { needsOrigin: false })).toBe(true)
})

it('tells programs from browsers', () => {
  expect(isLocalProgram(request({}))).toBe(true)
  expect(isLocalProgram(request({ origin: 'http://localhost:3000' }))).toBe(false)
  expect(isLocalProgram(request({}, '10.0.0.2'))).toBe(false)
})

it('finds the server of a folder', () => {
  const at = (root: string, startedAt = 0): RunningServer => ({ root, startedAt, url: '', token: '', pid: 0 })
  const servers = [at('/work'), at('/work/game', 1), at('/work/game', 2), at('/work/game-2')]
  expect(findServer('/work/game', servers)).toBe(servers[2])
  expect(findServer('/work/game/src/systems', servers)).toBe(servers[2])
  expect(findServer('/work/game-2', servers)).toBe(servers[3])
  expect(findServer('/work/apps', servers)).toBe(servers[0])
  expect(findServer('/', [servers[2]])).toBe(servers[2])
  expect(findServer('/other', servers)).toBeUndefined()
})

it('asks the page that is in front', async () => {
  const pages = new Pages()
  const page = () => ({ send: vi.fn(), socket: {} }) as any
  const [front, back] = [page(), page()]
  const info = { title: '', url: '', hasGame: true, openedAt: 0 }
  pages.update(front, { ...info, isVisible: true })
  pages.update(back, { ...info, isVisible: false })
  const result = pages.call('game_status', {})
  await Promise.resolve()
  expect(front.send).toHaveBeenCalledWith(EVENTS.call, { id: 1, name: 'game_status', args: {} })
  // Another page cannot answer in its place.
  pages.answer(back, 1, { text: 'wrong' })
  pages.answer(front, 1, { text: 'right' })
  expect(await result).toEqual({ text: 'right' })

  const lost = pages.call('game_status', {})
  await Promise.resolve()
  pages.remove(front)
  expect(await lost).toMatchObject({ isError: true })
})

it('waits for a page that loads again', async () => {
  const pages = new Pages()
  const result = pages.call('game_status', {})
  const client = { send: vi.fn((_: string, { id }: { id: number }) => pages.answer(client, id, { text: 'here' })) } as any
  pages.update(client, { title: '', url: '', isVisible: true, hasGame: true, openedAt: 0 })
  expect(await result).toEqual({ text: 'here' })
})

const TOOL: Tool = { name: 'echo', title: 'Echo', description: '', inputSchema: { type: 'object', properties: {} }, isReadOnly: true }

function createServer() {
  return createMcpServer({
    name: 'ineka',
    version: '1.0.0',
    instructions: 'Hello',
    tools: [TOOL],
    call: async (_, { text, image }) => {
      if (!text)
        throw new Error('There is no text')
      return { text: String(text), ...image ? { image: { mimeType: 'image/png', data: 'AA' } } : {} }
    },
  })
}

it('speaks the versions of MCP that start with a handshake', async () => {
  const handle = createServer()
  const ask = (method: string, params?: object): Promise<any> => handle({ jsonrpc: '2.0', id: 1, method, params })
  expect((await ask('initialize', { protocolVersion: '2025-06-18' })).result).toMatchObject({ protocolVersion: '2025-06-18', instructions: 'Hello', serverInfo: { name: 'ineka' } })
  expect((await ask('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion).toBe('2025-11-25')
  expect(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull()
  expect((await ask('ping')).result).toEqual({})
  expect((await ask('tools/list')).result).toEqual({ tools: [expect.objectContaining({ name: 'echo', annotations: expect.objectContaining({ readOnlyHint: true }) })] })
  expect((await ask('tools/call', { name: 'echo', arguments: { text: 'a', image: true } })).result).toEqual({ content: [{ type: 'text', text: 'a' }, { type: 'image', data: 'AA', mimeType: 'image/png' }] })
  expect((await ask('tools/call', { name: 'echo' })).result).toEqual({ content: [{ type: 'text', text: 'There is no text' }], isError: true })
  expect((await ask('tools/call', { name: 'nope' })).error.code).toBe(-32602)
  expect((await ask('resources/list')).error.code).toBe(-32601)
})

it('speaks the version of MCP without a handshake', async () => {
  const handle = createServer()
  const ask = (method: string, version: string, params?: object): Promise<any> =>
    handle({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': version } } })
  expect((await ask('server/discover', '2026-07-28')).result).toMatchObject({ resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {} } })
  expect((await ask('tools/list', '2026-07-28')).result).toMatchObject({ resultType: 'complete', cacheScope: 'public', tools: [{ name: 'echo' }] })
  expect((await ask('tools/call', '2026-07-28', { name: 'echo', arguments: { text: 'a' } })).result).toMatchObject({ resultType: 'complete', content: [{ text: 'a' }] })
  expect((await ask('tools/list', '2030-01-01')).error).toMatchObject({ code: -32022, data: { supported: ['2026-07-28'], requested: '2030-01-01' } })
})

it('reads messages in any pieces, and answers without waiting for the ones before', async () => {
  async function* cut(text: string): AsyncGenerator<Uint8Array> {
    const bytes = new TextEncoder().encode(text)
    for (let i = 0; i < bytes.length; i += 3)
      yield bytes.slice(i, i + 3)
  }
  const lines: string[] = []
  for await (const line of readLines(cut('é1\n\nàb\nend')))
    lines.push(line)
  expect(lines).toEqual(['é1', 'àb', 'end'])

  const written: string[] = []
  await serveLines(cut('{"id":1}\nnot json\n{"id":2}\n'), line => written.push(line), async (message: any) => {
    await new Promise(resolve => setTimeout(resolve, message.id === 1 ? 30 : 0))
    return { id: message.id }
  })
  expect(written.map(line => JSON.parse(line).id)).toEqual([null, 2, 1])
})

it('describes its tools in few words', () => {
  // They are in the context of the agent all the time.
  expect(JSON.stringify(GAME_TOOLS).length).toBeLessThan(9000)
})

it('finds the part of the documentation about something', () => {
  const docs = new Map([
    ['physics', '# Physics\nBodies move.\n\n## Move and slide\nUse `moveAndSlide` for a player.\n\n```sh\n# not a heading\n```\n'],
    ['audio', '# Audio\nPlay a sound for the player.\n'],
    ['example-zoo', '# Example: zoo\nzebra\n'],
  ])
  expect(splitSections('physics', docs.get('physics')!).map(({ title }) => title)).toEqual(['Physics', 'Move and slide'])
  expect(searchDocs(docs, 'slides')[0].title).toBe('Move and slide')
  expect(askDocs(docs, { query: 'sound' })).toContain('Play a sound')
  expect(askDocs(docs, { query: 'zebra' })).toContain('Nothing about "zebra"')
  expect(askDocs(docs, {})).toContain('- audio: Audio')
  expect(askDocs(docs, { page: 'example-zoo' })).toContain('zebra')
  expect(() => askDocs(docs, { page: 'nope' })).toThrow('There are physics, audio')
})

it('keeps what others wrote in the files of a project', () => {
  const config = addServer('{"mcpServers":{"other":{"command":"x"}},"more":1}')
  expect(JSON.parse(config)).toMatchObject({ more: 1, mcpServers: { other: { command: 'x' }, ineka: { command: 'npx' } } })
  expect(addServer(config)).toBe(config)
  expect(() => addServer('{')).toThrow('not valid JSON')

  const text = addBlock('# Mine\n', 'one')
  expect(text).toBe('# Mine\n\n<!-- ineka:start -->\none\n<!-- ineka:end -->\n')
  expect(addBlock(`${text}\nAfter\n`, 'two')).toBe('# Mine\n\n<!-- ineka:start -->\ntwo\n<!-- ineka:end -->\n\nAfter\n')
  expect(addBlock(text, 'one')).toBe(text)
})

it('tells the developer what the agents of the project miss', () => {
  const project = mkdtempSync(join(tmpdir(), 'ineka-setup-'))
  const game = join(project, 'games', 'snake')
  mkdirSync(join(project, '.git'))
  mkdirSync(game, { recursive: true })
  const change = (file: string, edit: (text: string) => string): void => writeFileSync(join(project, file), edit(readFileSync(join(project, file), 'utf8')))
  try {
    expect(checkSetup(game)).toEqual([expect.stringMatching(/run "npx ineka init" in .*snake/)])
    // An AGENTS.md about something else says nothing of the game.
    writeFileSync(join(project, 'AGENTS.md'), '# Mine\n')
    expect(checkSetup(game)).toHaveLength(1)

    // Only what is left to do.
    expect(getNextSteps(game)).toHaveLength(2)
    writeFileSync(join(game, 'vite.config.mts'), 'export default { plugins: [inekaAgent()] }')
    expect(getNextSteps(game)).toEqual([expect.stringContaining('@ineka/editor')])
    writeFileSync(join(game, 'package.json'), '{"dependencies":{"@ineka/editor":"1.0.0"}}')
    expect(getNextSteps(game)).toEqual([])

    // The files of a monorepo are often at its root.
    init(project)
    expect(checkSetup(game)).toEqual([])
    expect(checkSetup(project)).toEqual([])

    // A formatter, Git on Windows, and a skill that nobody wants.
    change('AGENTS.md', text => text.replaceAll('\n', '\r\n'))
    rmSync(join(project, '.agents'), { recursive: true })
    expect(checkSetup(game)).toEqual([])

    change('.claude/skills/ineka-debug/SKILL.md', text => `${text}\nMore`)
    expect(checkSetup(game)).toEqual([expect.stringContaining('from another version')])
    init(project)
    expect(checkSetup(game)).toEqual([])

    change('AGENTS.md', text => text.replace('made with Ineka', 'made with an older Ineka'))
    expect(checkSetup(game)).toEqual([expect.stringContaining('from another version')])
  }
  finally {
    rmSync(project, { recursive: true, force: true })
  }
})
