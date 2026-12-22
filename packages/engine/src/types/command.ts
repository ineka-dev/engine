/** Something that tools can run in the game, such as "win the level". */
export interface Command {
  /** How it is called, as in `spawnBall(3)`. */
  readonly name: string
  readonly run: (...args: any[]) => unknown
  /** What it does, in a few words. */
  readonly description?: string
  readonly group?: string
  /** How to call it, with its arguments: `spawnBall(count = 1)`. */
  readonly usage?: string
}
