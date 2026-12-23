import type { Engine } from '@ineka/engine'
import type { AdvanceOptions, GameDriver, ListOptions } from '@ineka/test'
import type { ChatImage, ToolResult } from '../protocol'
import type { Hints } from './hints'
import type { Log } from './logs'
import { destroyNode } from '@ineka/engine'
import { seedRandom, toJson } from '@ineka/test'
import { measurePerformance } from './performance'

export interface PageGame {
  readonly driver: GameDriver
  readonly logs: readonly Log[]
  readonly hints: Hints
}

/** How long one call can take. An agent cannot do anything else in the meantime. */
const MAX_SECONDS = 25
const SEVERITY = ['debug', 'info', 'warn', 'error']

/** Runs a tool on the game of this page. It fails with a message for the agent. */
export async function runTool({ driver, logs, hints }: PageGame, name: string, args: Record<string, any>): Promise<ToolResult> {
  const { engine } = driver
  switch (name) {
    case 'game_status': {
      const listed = hints.list(engine)
      return json({
        ...driver.summarize(),
        selected: getSelection(engine),
        errors: logs.filter(({ level }) => level === 'error').slice(-5).map(formatLog),
        ...listed.length > 0 && { hints: listed },
      })
    }

    case 'game_inspect': {
      const options: ListOptions = args
      if (options.target && !options.where && !options.fields && driver.count(options.target) === 1)
        return json(driver.describe(options.target))
      return json(driver.list(options))
    }

    case 'game_set': {
      const values = Object.entries(args.values ?? {})
      const leave = Object.entries<number>(args.leave ?? {})
      if (values.length + leave.length === 0)
        throw new Error('There is nothing to change: give values by address, such as { "values": { "Player.Transform.x": 400 } }')
      for (const [address, count] of leave) {
        const nodes = driver.findAll(address)
        if (nodes.length < count)
          throw new Error(`Only ${nodes.length} nodes match ${address}`)
        nodes.slice(count).filter(id => engine.graph.isValid(id)).forEach(id => destroyNode(engine, id))
      }
      values.forEach(([address, value]) => driver.set(address, value))
      return json(Object.fromEntries([...values.map(([address]) => [address, toJson(driver.get(address))]), ...leave.map(([address]) => [address, driver.count(address)])]))
    }

    case 'game_advance': {
      if (args.pointer)
        driver.movePointer(args.pointer.x, args.pointer.y)
      const putBack = args.seed === undefined ? () => {} : seedRandom(args.seed)
      try {
        return json(await driver.advance({ ...args as AdvanceOptions, maxSeconds: MAX_SECONDS }))
      }
      finally {
        putBack()
      }
    }

    case 'game_control':
      if (args.speed)
        engine.time.scale = args.speed
      if (args.action === 'play')
        driver.release()
      else if (args.action === 'hold')
        driver.hold()
      else if (args.action === 'restart')
        await driver.restart()
      else
        throw new Error('The action has to be play, hold, restart or reload')
      return { text: args.action === 'play' ? 'The game runs.' : 'Done.' }

    case 'game_command': {
      const value = await driver.run(args.name, ...args.args ?? [])
      return value === undefined ? { text: 'Done.' } : json(toJson(value))
    }

    case 'game_performance':
      return json(await measurePerformance({ driver, seconds: args.seconds, port: args.port }))

    case 'game_screenshot':
      return { text: 'The game as it is now.', image: takeScreenshot(engine, args.size) }

    case 'game_logs': {
      const least = SEVERITY.indexOf(args.level ?? 'all')
      const listed = logs.filter(({ level }) => SEVERITY.indexOf(level) >= least).slice(-(args.limit ?? 30))
      return { text: listed.map(formatLog).join('\n') || 'Nothing was logged.' }
    }
  }
  throw new Error(`There is no tool ${name}`)
}

function json(value: unknown): ToolResult {
  return { text: JSON.stringify(value) }
}

function formatLog({ level, text, count }: Log): string {
  return `[${level}] ${text}${count > 1 ? ` (${count} times)` : ''}`
}

/** What the developer has selected in `@ineka/editor`. */
function getSelection(engine: Engine): string[] | undefined {
  const selection = (engine.context.editor as { selection?: () => string[] } | undefined)?.selection?.()
  return selection?.length ? selection.slice(0, 20) : undefined
}

/** Draws the game and copies it. */
export function takeScreenshot(engine: Engine, size: number = 800): ChatImage {
  const canvas = engine.context.view?.canvas
  if (!canvas)
    throw new Error('The game has no renderer')
  // The picture of a WebGL canvas is only there until the browser shows it. Drawing changes nothing in the game.
  for (const system of engine.systems) {
    if (system.phase === 'render' && system.enabled)
      system.run(engine, 0)
  }
  const scale = Math.min(1, size / Math.max(canvas.width, canvas.height))
  const copy = document.createElement('canvas')
  copy.width = Math.max(1, Math.round(canvas.width * scale))
  copy.height = Math.max(1, Math.round(canvas.height * scale))
  const context = copy.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(canvas, 0, 0, copy.width, copy.height)
  const mimeType = 'image/png'
  return { mimeType, data: copy.toDataURL(mimeType).split(',')[1] }
}
