import type { ChatChange, ChatEntry, ChatMessage, ChatRequest, ChatState, PermissionOption } from '../protocol'
import type { Agent } from './agents'
import type { Runner, RunnerHost, RunnerOptions } from './runner'
import { readFileSync, writeFileSync } from 'node:fs'
import { cut } from './runner'

/** How often a text being written is sent, in milliseconds. */
const WRITE_INTERVAL = 40
const MAX_ENTRIES = 400
/** How long an agent that does nothing keeps running, in milliseconds. The next message starts it again. */
const IDLE_TIME = 10 * 60_000

export interface ChatOptions {
  readonly agents: readonly Agent[]
  readonly unavailable: string | null
  readonly cwd: string
  readonly mcp: RunnerOptions['mcp']
  /** Where the conversation is kept, to go on with it after the server has started again. */
  readonly file: string
  readonly broadcast: (change: ChatChange) => void
  /** Called when the agent has done everything. */
  readonly onIdle: () => void
}

interface SavedChat {
  /** Whether the agent was working: the server can stop at any time, for example when the configuration of Vite changes. */
  isWorking: boolean
  agent: string
  session: string | null
  entries: ChatEntry[]
}

/** The conversation between the developer and an agent. */
export class Chat {
  private _entries: ChatEntry[] = []
  private _agent: Agent | undefined
  private _session: string | null = null
  private _runner: Runner | null = null
  private _status: ChatState['status'] = 'idle'
  /** Counts the conversations, so that an agent that was stopped cannot write in the next one. */
  private _conversation = 0
  private _nextId = 1
  /** Agents number what they do, and some start again at 1. */
  private _turn = ''
  private _idleTimer: NodeJS.Timeout | undefined
  private readonly _questions = new Map<string, (option: string | null) => void>()
  private readonly _unsent = new Map<string, NodeJS.Timeout>()

  constructor(private readonly _options: ChatOptions) {
    this._agent = _options.agents[0]
    this._restore()
  }

  public get state(): ChatState {
    const { agents, unavailable } = this._options
    return {
      unavailable: unavailable ?? (this._agent ? null : 'No coding agent was found on this machine. Install one, such as Claude Code, Codex, Gemini CLI or opencode, then start the development server again.'),
      agents: agents.map(({ id, label }) => ({ id, label })),
      agent: this._agent?.id ?? null,
      status: this._status,
      entries: this._entries,
    }
  }

  public handle(request: ChatRequest): void {
    if (this.state.unavailable)
      return
    switch (request.type) {
      case 'send':
        void this._send(request.message)
        break
      case 'cancel':
        this._cancelQuestions()
        this._runner?.cancel()
        break
      case 'reset':
        this._reset(request.agent)
        break
      case 'answer':
        this._answer(request.entry, request.option)
    }
  }

  /** Asks the developer to allow something. Gives null when nobody will answer. */
  public ask(title: string, detail: string | undefined, options: readonly PermissionOption[]): Promise<string | null> {
    if (this._status !== 'working')
      return Promise.resolve(null)
    const id = this._createId()
    this._put({ id, kind: 'permission', title, detail, options })
    return new Promise(resolve => this._questions.set(id, resolve))
  }

  public dispose(): void {
    this._flush()
    this._save()
    this._stop()
  }

  private async _send(message: ChatMessage): Promise<void> {
    if (this._status === 'working' || (!message.text.trim() && !message.images?.length))
      return
    const { cwd, mcp, onIdle } = this._options
    const conversation = this._conversation
    this._turn = this._createId()
    clearTimeout(this._idleTimer)
    this._put({ id: this._createId(), kind: 'user', text: message.text, references: message.references, imageCount: message.images?.length ?? 0 })
    this._setStatus('working')
    this._save()
    try {
      this._runner ??= this._agent!.create({ cwd, mcp, session: this._session, host: this._createHost(conversation) })
      await this._runner.send(message)
    }
    catch (error) {
      if (conversation === this._conversation)
        this._put({ id: this._createId(), kind: 'notice', level: 'error', text: cut((error as Error).message, 1000) })
    }
    if (conversation !== this._conversation)
      return
    this._cancelQuestions()
    // What was stopped halfway.
    for (const entry of this._entries) {
      if (entry.kind === 'tool' && entry.status === 'running')
        this._put({ ...entry, status: 'failed' })
    }
    this._flush()
    this._setStatus('idle')
    this._save()
    onIdle()
    this._idleTimer = setTimeout(() => this._stopRunner(), IDLE_TIME)
    this._idleTimer.unref()
  }

  private _createHost(conversation: number): RunnerHost {
    const isCurrent = (): boolean => conversation === this._conversation
    return {
      addText: (name, text) => {
        if (!isCurrent())
          return
        const id = `${this._turn}-${name}`
        const entry = this._entries.findLast(other => other.id === id)
        this._put({ id, kind: 'agent', text: (entry?.kind === 'agent' ? entry.text : '') + text }, true)
      },
      setTool: (name, { title, status, detail }) => {
        if (!isCurrent())
          return
        const id = `${this._turn}-${name}`
        const entry = this._entries.findLast(other => other.id === id)
        const previous = entry?.kind === 'tool' ? entry : undefined
        this._put({ id, kind: 'tool', title: title ?? previous?.title ?? 'Use a tool', status: status ?? previous?.status ?? 'running', detail: detail ?? previous?.detail })
      },
      notify: (level, text) => {
        if (isCurrent())
          this._put({ id: this._createId(), kind: 'notice', level, text })
      },
      ask: (title, detail, options) => isCurrent() ? this.ask(title, detail, options) : Promise.resolve(null),
      saveSession: (id) => {
        if (!isCurrent())
          return
        this._session = id
        this._save()
      },
    }
  }

  private _reset(agent?: string): void {
    this._stop()
    this._entries = []
    this._session = null
    this._agent = this._options.agents.find(({ id }) => id === agent) ?? this._agent
    this._status = 'idle'
    this._save()
    this._options.broadcast({ type: 'state', state: this.state })
    this._options.onIdle()
  }

  private _stop(): void {
    this._conversation++
    this._cancelQuestions()
    for (const timer of this._unsent.values())
      clearTimeout(timer)
    this._unsent.clear()
    this._stopRunner()
  }

  private _stopRunner(): void {
    clearTimeout(this._idleTimer)
    this._runner?.dispose()
    this._runner = null
  }

  private _answer(id: string, option: string): void {
    const entry = this._entries.find(other => other.id === id)
    if (entry?.kind !== 'permission' || entry.answer !== undefined || !entry.options.some(other => other.id === option))
      return
    this._put({ ...entry, answer: option })
    this._questions.get(id)?.(option)
    this._questions.delete(id)
  }

  private _cancelQuestions(): void {
    for (const [id, resolve] of this._questions) {
      const entry = this._entries.find(other => other.id === id)
      if (entry?.kind === 'permission')
        this._put({ ...entry, answer: 'cancelled' })
      resolve(null)
    }
    this._questions.clear()
  }

  /** Adds or replaces an entry, and tells the pages: a little later for a text that is still being written. */
  private _put(entry: ChatEntry, canWait: boolean = false): void {
    const index = this._entries.findLastIndex(({ id }) => id === entry.id)
    if (index === -1)
      this._entries = [...this._entries, entry].slice(-MAX_ENTRIES)
    else
      this._entries = this._entries.with(index, entry)

    if (!canWait) {
      // In the order they were written.
      this._flush()
      this._options.broadcast({ type: 'entry', entry })
    }
    else if (!this._unsent.has(entry.id)) {
      this._unsent.set(entry.id, setTimeout(() => this._sendEntry(entry.id), WRITE_INTERVAL))
    }
  }

  private _flush(): void {
    for (const id of [...this._unsent.keys()])
      this._sendEntry(id)
  }

  private _sendEntry(id: string): void {
    clearTimeout(this._unsent.get(id))
    this._unsent.delete(id)
    const entry = this._entries.findLast(other => other.id === id)
    if (entry)
      this._options.broadcast({ type: 'entry', entry })
  }

  private _setStatus(status: ChatState['status']): void {
    this._status = status
    this._options.broadcast({ type: 'status', status })
  }

  private _createId(): string {
    return `chat-${Date.now().toString(36)}-${this._nextId++}`
  }

  private _save(): void {
    if (!this._agent)
      return
    const saved: SavedChat = { isWorking: this._status === 'working', agent: this._agent.id, session: this._session, entries: this._entries }
    try {
      writeFileSync(this._options.file, JSON.stringify(saved), { mode: 0o600 })
    }
    catch {
      // The conversation is then forgotten with the server.
    }
  }

  private _restore(): void {
    try {
      const { isWorking, agent, session, entries } = JSON.parse(readFileSync(this._options.file, 'utf8')) as SavedChat
      const found = this._options.agents.find(({ id }) => id === agent)
      if (!found || !Array.isArray(entries))
        return
      this._agent = found
      this._session = session
      this._entries = entries.map(entry => entry.kind === 'permission' && entry.answer === undefined ? { ...entry, answer: 'cancelled' } : entry)
      if (isWorking)
        this._entries.push({ id: this._createId(), kind: 'notice', level: 'info', text: 'The development server has stopped or started again before the agent was done. Tell it to go on.' })
    }
    catch {
      // There is no conversation yet.
    }
  }
}
