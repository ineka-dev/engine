import type { EngineOptions } from '@ineka/engine'
import { Engine } from '@ineka/engine'
import { GameDriver } from './driver'

export interface TestGameOptions extends EngineOptions {
  /**
   * What `Math.random` starts from, so that a test gives the same result each time.
   * Set it to null to keep the real one.
   * @default 1
   */
  seed?: number | null
  /** The folder of the files that the game fetches, such as `public`. Only outside of a browser. */
  files?: string
  /**
   * Whether a system that fails makes the test fail. The engine itself only logs it.
   * @default true
   */
  throwErrors?: boolean
}

/** A game made by {@link createTestGame}. */
export class TestGame extends GameDriver {
  /** @internal */
  public readonly undo: (() => void)[] = []

  /** Destroys the game, and puts back what the test had replaced. */
  public destroy(): void {
    this.dispose()
    this.engine.destroy()
    for (const undo of this.undo.splice(0))
      undo()
  }

  public [Symbol.dispose](): void {
    this.destroy()
  }
}

/**
 * Creates a game to play from a test, in Node or in a browser. It has no renderer and no clock:
 * it advances when it is told to, as fast as it can.
 *
 * Give it the part of the game that installs the plugins and starts the first scene, without the renderer.
 *
 * @example
 * ```ts
 * const game = await createTestGame(async (engine) => {
 *   engine.use(keyboardPlugin()).use(collisionPlugin()).use(physicsPlugin())
 *   await switchScene(engine, Level, { number: 1 })
 * })
 * await game.advance({ steps: 30, hold: ['keyboard:ArrowRight'] })
 * expect(game.get('Player.Transform.x')).toBeGreaterThan(100)
 * game.destroy()
 * ```
 */
export async function createTestGame(setup?: (engine: Engine) => unknown, { seed = 1, files, throwErrors = true, ...options }: TestGameOptions = {}): Promise<TestGame> {
  const undo: (() => void)[] = []
  if (seed !== null)
    undo.push(seedRandom(seed))
  if (files !== undefined)
    undo.push(await serveFiles(files))

  let game: TestGame | undefined
  try {
    game = new TestGame(new Engine(options), { throwErrors })
    game.undo.push(...undo)
    game.hold()
    await setup?.(game.engine)
    return game
  }
  catch (error) {
    if (game)
      game.destroy()
    else
      undo.forEach(cleanup => cleanup())
    throw error
  }
}

/**
 * Makes `Math.random` give the same numbers each time. Returns a function that puts the real one back.
 * It is Mulberry32: short, fast, and random enough for a game.
 */
export function seedRandom(seed: number): () => void {
  const { random } = Math
  let state = seed | 0
  Math.random = () => {
    state = (state + 0x6D2B79F5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32
  }
  return () => {
    Math.random = random
  }
}

/** Makes `fetch` read the files of a folder for addresses without a host, which mean nothing in Node. */
async function serveFiles(folder: string): Promise<() => void> {
  const [{ readFile }, { resolve, sep }] = await Promise.all([import('node:fs/promises'), import('node:path')])
  const root = resolve(folder)
  const { fetch } = globalThis
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (/^[a-z][a-z\d+.-]*:/i.test(url))
      return fetch(input, init)
    const path = resolve(root, `.${sep}${decodeURIComponent(url.split(/[?#]/)[0]).replace(/^\.?\//, '')}`)
    if (!path.startsWith(root + sep))
      return new Response(null, { status: 404 })
    try {
      return new Response(new Uint8Array(await readFile(path)))
    }
    catch {
      return new Response(null, { status: 404, statusText: `${path} does not exist` })
    }
  }
  return () => {
    globalThis.fetch = fetch
  }
}
