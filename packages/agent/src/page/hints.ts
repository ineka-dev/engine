import type { Engine } from '@ineka/engine'

/** How long a game has to install its editor after its start: it can load it apart from the rest. */
const EDITOR_DELAY = 1000
const NO_EDITOR = 'This game has no editor. engine.use(editorPlugin()) of @ineka/editor adds its nodes and values, a performance window, debug layers and commands, on top of the game and never in a build: "npx ineka docs editor"'

/**
 * Says what the project could have, in the console and to the agents. Nobody reads the output of a
 * server that runs in the background, but the console of the page is often looked at.
 */
export class Hints {
  /** Null until the server has sent them, and for good when they are turned off. */
  private _project: readonly string[] | null = null
  private _engine: Engine | null = null
  private _isStarted = false
  private readonly _said = new Set<string>()

  /** From the server, when the page connects. */
  public setProject(project: readonly string[]): void {
    this._project = project
    this._say()
  }

  public setEngine(engine: Engine): void {
    this._engine = engine
    this._isStarted = false
    this._say()
    engine.on('start', () => setTimeout(() => {
      if (this._engine !== engine)
        return
      this._isStarted = true
      this._say()
    }, EDITOR_DELAY))
  }

  /** What an agent should know now. */
  public list(engine: Engine): string[] {
    if (!this._project)
      return []
    return engine.hasPlugin('editor') ? [...this._project] : [...this._project, NO_EDITOR]
  }

  /** Not before there is a game: the page can be about something else. */
  private _say(): void {
    if (!this._project || !this._engine || this._engine.isDestroyed)
      return
    for (const hint of this._isStarted ? this.list(this._engine) : this._project) {
      if (this._said.has(hint))
        continue
      this._said.add(hint)
      // eslint-disable-next-line no-console -- nothing is wrong with the game
      console.info(`[ineka] ${hint}`)
    }
  }
}
