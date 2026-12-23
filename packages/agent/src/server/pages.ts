import type { WebSocketClient } from 'vite'
import type { PageInfo, ToolResult } from '../protocol'
import { EVENTS } from '../protocol'

/** How long a page has to answer, in milliseconds. A game can advance by many steps. */
const TIMEOUT = 60_000
/** How long a page that loads again is waited for: this is what happens after each change of the code. */
const RELOAD_TIMEOUT = 5000

interface Page extends PageInfo {
  readonly client: WebSocketClient
  readonly usedAt: number
}

interface Call {
  readonly client: WebSocketClient
  readonly resolve: (result: ToolResult) => void
  readonly timer: NodeJS.Timeout
}

/** The pages that show the game, and what is asked of them. */
export class Pages {
  private readonly _pages = new Map<WebSocketClient, Page>()
  private readonly _calls = new Map<number, Call>()
  private _waiting: (() => void)[] = []
  private _nextId = 1
  private _useCount = 0

  public get clients(): WebSocketClient[] {
    return [...this._pages.keys()]
  }

  public get infos(): ReadonlyMap<WebSocketClient, PageInfo> {
    return this._pages
  }

  public update(client: WebSocketClient, info: PageInfo): void {
    this._pages.set(client, { ...info, client, usedAt: ++this._useCount })
    if (info.hasGame)
      this._waiting.splice(0).forEach(resolve => resolve())
  }

  public remove(client: WebSocketClient): void {
    this._pages.delete(client)
    for (const [id, call] of this._calls) {
      if (call.client === client)
        this.answer(client, id, { isError: true, text: 'The page was closed or loaded again before it answered. Try again.' })
    }
  }

  public answer(client: WebSocketClient, id: number, result: ToolResult): void {
    const call = this._calls.get(id)
    if (call?.client !== client)
      return
    clearTimeout(call.timer)
    this._calls.delete(id)
    call.resolve(result)
  }

  /** Asks the page that the developer used last, or the given one. */
  public async call(name: string, args: unknown, client?: WebSocketClient): Promise<ToolResult> {
    const wanted = client && this._pages.get(client)
    if (wanted)
      return this._ask(wanted, name, args)
    if (!this._choose()?.hasGame)
      await this._waitForGame()
    const page = this._choose()
    if (!page)
      return { isError: true, text: 'The development server runs, but no page shows the game: open its address in a browser' }
    return this._ask(page, name, args)
  }

  /** Lets the game go on, if there is one. */
  public release(): void {
    const page = this._choose()
    if (page?.hasGame)
      void this._ask(page, 'release', {})
  }

  public dispose(): void {
    for (const client of this.clients)
      this.remove(client)
  }

  private _ask({ client }: Page, name: string, args: unknown): Promise<ToolResult> {
    const id = this._nextId++
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.answer(client, id, { isError: true, text: `The page did not answer in ${TIMEOUT / 1000} seconds: a loop of the game may never end` }), TIMEOUT)
      this._calls.set(id, { client, resolve, timer })
      client.send(EVENTS.call, { id, name, args })
    })
  }

  private _choose(): Page | undefined {
    return [...this._pages.values()].sort((a, b) =>
      Number(b.hasGame) - Number(a.hasGame) || Number(b.isVisible) - Number(a.isVisible) || b.usedAt - a.usedAt)[0]
  }

  private _waitForGame(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, RELOAD_TIMEOUT)
      this._waiting.push(() => {
        clearTimeout(timer)
        resolve()
      })
    })
  }
}
