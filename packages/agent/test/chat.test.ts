import type { ChatChange, ChatEntry, ChatState } from '../src/protocol'
import { mkdtempSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { findAgents } from '../src/chat/agents'
import { Chat } from '../src/chat/chat'
import { describeTool } from '../src/chat/claude'
import { applyChange } from '../src/page'

const fake = (name: string): string => fileURLToPath(new URL(`./fake/${name}.mjs`, import.meta.url))
let folder: string
let chats: Chat[]

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'ineka-chat-test-'))
  chats = []
  symlinkSync(fake('claude'), join(folder, 'claude'))
  vi.stubEnv('PATH', [folder, dirname(process.execPath), '/usr/bin'].join(delimiter))
})

afterEach(() => {
  chats.forEach(chat => chat.dispose())
  vi.unstubAllEnvs()
  rmSync(folder, { recursive: true })
})

/** A chat, and what a page knows of it. */
function open(agent: 'claude' | 'acp') {
  const agents = agent === 'claude' ? findAgents('claude').slice(0, 1) : findAgents({ command: process.execPath, args: [fake('acp')], label: 'Fake' })
  const onIdle = vi.fn()
  const page = { state: null as ChatState | null }
  const chat = new Chat({
    agents,
    unavailable: null,
    cwd: folder,
    mcp: { command: 'node', args: [], env: {} },
    file: join(folder, 'chat.json'),
    broadcast: (change: ChatChange) => { page.state = applyChange(page.state, change) },
    onIdle,
  })
  page.state = chat.state
  chats.push(chat)
  const send = (text: string): void => chat.handle({ type: 'send', message: { text, references: [] } })
  const isIdle = (): Promise<void> => vi.waitFor(() => expect(page.state!.status).toBe('idle'), 5000)
  const show = (): string[] => page.state!.entries.map(entry => `${entry.kind}: ${'title' in entry ? entry.title : entry.text}`)
  const last = (): ChatEntry => page.state!.entries.at(-1)!
  return { chat, page, send, isIdle, show, last, onIdle }
}

/** Until the agent has started and named its conversation, which takes longer on a busy computer. */
function hasSession(): Promise<void> {
  return vi.waitFor(() => expect(JSON.parse(readFileSync(join(folder, 'chat.json'), 'utf8')).session).toBe('session-1'), 5000)
}

it('shows what Claude Code writes and does', async () => {
  const { page, send, isIdle, show, onIdle, chat } = open('claude')
  send('hi')
  expect(page.state!.status).toBe('working')
  await isIdle()
  expect(show()).toEqual(['user: hi', 'agent: Hello', 'tool: Look at the whole game', 'agent: resumed: false, got: hi'])
  expect(page.state!.entries[2]).toMatchObject({ status: 'failed', detail: 'No game' })
  expect(page.state).toEqual(chat.state)
  expect(onIdle).toHaveBeenCalledOnce()
})

it('goes on with the conversation after the server has started again', async () => {
  const first = open('claude')
  first.send('one')
  await first.isIdle()
  first.chat.dispose()
  expect(statSync(join(folder, 'chat.json')).mode & 0o777).toBe(0o600)

  const second = open('claude')
  expect(second.show()).toHaveLength(4)
  second.send('two')
  await second.isIdle()
  expect(second.show().at(-1)).toBe('agent: resumed: true, got: two')
})

it('says that the server has stopped in the middle of an answer', async () => {
  const first = open('claude')
  first.send('hang')
  await hasSession()
  // The new server starts before the last one stops.
  const second = open('claude')
  first.chat.dispose()
  expect(second.show()).toEqual(['user: hang', expect.stringContaining('Tell it to go on')])
  expect(second.page.state!.status).toBe('idle')
  second.send('two')
  await second.isIdle()
  expect(second.show().at(-1)).toBe('agent: resumed: true, got: two')
})

it('stops, then goes on', async () => {
  const { chat, send, isIdle, show } = open('claude')
  send('hang')
  await hasSession()
  chat.handle({ type: 'cancel' })
  await isIdle()
  send('again')
  await isIdle()
  expect(show().at(-1)).toBe('agent: resumed: true, got: again')
})

it('says why an agent has stopped', async () => {
  const { send, isIdle, last } = open('claude')
  send('crash')
  await isIdle()
  expect(last()).toMatchObject({ kind: 'notice', level: 'error', text: 'You are not logged in' })
})

it('forgets everything with a new conversation, also what still comes from the last one', async () => {
  const { chat, page, send } = open('claude')
  send('hi')
  chat.handle({ type: 'reset' })
  await new Promise(resolve => setTimeout(resolve, 300))
  expect(page.state).toMatchObject({ status: 'idle', entries: [] })
  expect(JSON.parse(readFileSync(join(folder, 'chat.json'), 'utf8'))).toMatchObject({ session: null, entries: [] })
})

it('asks the developer what an agent may do', async () => {
  const { chat, send, isIdle, show, last } = open('acp')
  for (const [option, answer] of [['yes', 'Edited'], ['no', 'Not edited']]) {
    send('edit')
    await vi.waitFor(() => expect(last()).toMatchObject({ kind: 'permission', title: 'Edit a file' }), 5000)
    expect(last()).not.toHaveProperty('answer')
    // Neither an option that does not exist, nor a second answer.
    chat.handle({ type: 'answer', entry: last().id, option: 'maybe' })
    chat.handle({ type: 'answer', entry: last().id, option })
    chat.handle({ type: 'answer', entry: last().id, option: 'yes' })
    await isIdle()
    expect(show().slice(-3)).toEqual(['tool: Edit a file', 'permission: Edit a file', `agent: ${answer}`])
  }
  expect(show()[1]).toBe('agent: Let me see')
})

it('cancels a question, and an agent that speaks ACP', async () => {
  const { chat, page, send, isIdle, last } = open('acp')
  send('edit')
  await vi.waitFor(() => expect(last().kind).toBe('permission'), 5000)
  chat.handle({ type: 'cancel' })
  await isIdle()
  expect(page.state!.entries.find(({ kind }) => kind === 'permission')).toMatchObject({ answer: 'cancelled' })

  send('hang')
  await new Promise(resolve => setTimeout(resolve, 100))
  chat.handle({ type: 'cancel' })
  await isIdle()
})

it('does not show again what an agent tells when it loads a conversation', async () => {
  const first = open('acp')
  first.send('edit')
  await vi.waitFor(() => expect(first.last().kind).toBe('permission'), 5000)
  first.chat.handle({ type: 'answer', entry: first.last().id, option: 'yes' })
  await first.isIdle()
  first.chat.dispose()

  const second = open('acp')
  second.send('edit')
  await vi.waitFor(() => expect(second.last()).toMatchObject({ kind: 'permission' }), 5000)
  expect(second.show()).toEqual([...first.show(), 'user: edit', 'agent: Let me see', 'tool: Edit a file', 'permission: Edit a file'])
})

it('refuses to ask anything when no agent works', async () => {
  const { chat, show } = open('claude')
  expect(await chat.ask('Run a command', 'rm', [])).toBeNull()
  expect(show()).toEqual([])
})

it('only knows the agents that it can start', () => {
  expect(() => findAgents('clade')).toThrow('There is no agent "clade"')
  vi.stubEnv('PATH', folder)
  expect(findAgents().map(({ id }) => id)).toEqual(['claude'])
})

it('describes the calls of tools', () => {
  expect(describeTool('Edit', { file_path: '/game/src/a.ts', old_string: 'a', new_string: 'b' }, '/game')).toEqual({ title: 'Edit src/a.ts', detail: '- a\n+ b' })
  expect(describeTool('Bash', { command: 'ls' }, '/game')).toEqual({ title: 'Run a command', detail: 'ls' })
  expect(describeTool('mcp__linear__search', {}, '/game')).toEqual({ title: 'linear: search', detail: undefined })
})
