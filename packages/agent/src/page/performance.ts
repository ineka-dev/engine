import type { Engine, GraphicsTiming, System } from '@ineka/engine'
import type { GameDriver } from '@ineka/test'
import type { FunctionsReport, Recording } from '../functions'
import { startFunctions } from './functions'

export interface PerformanceReport {
  seconds: number
  framesPerSecond: number
  /** The time between two frames, in milliseconds. 95 frames of 100 are shorter than `most`. */
  frame: { average: number, most: number, longest: number }
  graphicsCard: {
    /** What draws, as the browser names it. */
    name?: string
    /** Per frame, in milliseconds, or null when the browser does not tell. */
    average: number | null
    passes?: Record<string, number>
    note?: string
  }
  systems: {
    /** All of them, per frame, in milliseconds. */
    average: number
    slowest: Record<string, { average: number, longest: number }>
  }
  /** Which functions take the time, or why the browser does not tell. With a debugging port, what the server needs to know it. */
  functions: FunctionsReport | Recording | string
  nodeCount: number
  /** The size of the canvas, in pixels. */
  pixels?: string
  isPaused?: true
}

const MAX_SYSTEMS = 12
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i

const round = (value: number): number => Math.round(value * 100) / 100

/** Measures the game while it runs on its clock. What was already measuring, such as the editor, goes on. */
export async function measurePerformance({ driver, seconds = 5, port }: { driver: GameDriver, seconds?: number, port?: number }): Promise<PerformanceReport> {
  const { engine } = driver
  if (document.visibilityState !== 'visible')
    throw new Error('The page is hidden, so the browser draws nothing. Bring it to the front, then measure again')

  const isHeld = driver.isHeld
  if (isHeld)
    driver.release()
  if (!engine.isRunning) {
    if (isHeld)
      driver.hold()
    throw new Error('The game is stopped: it has to call engine.run() to be measured')
  }

  const systems = new Map<System, { total: number, current: number, longest: number }>()
  const intervals: number[] = []
  const passes = new Map<string, number>()
  const card = { count: 0, total: 0, isUnknown: false }
  let last: number | null = null

  const measureSystem = (system: System, duration: number): void => {
    let entry = systems.get(system)
    if (!entry)
      systems.set(system, entry = { total: 0, current: 0, longest: 0 })
    entry.current += duration
  }
  const measureCard = (timing: GraphicsTiming | null): void => {
    if (!timing) {
      card.isUnknown = true
      return
    }
    card.count++
    card.total += timing.total
    for (const [name, time] of timing.passes)
      passes.set(name, (passes.get(name) ?? 0) + time)
  }
  const stopFunctions = startFunctions(engine, port !== undefined)
  let functions: ReturnType<typeof stopFunctions>
  const stops = [engine.measureSystems(measureSystem), engine.measureGraphics(measureCard, { passes: true }), engine.on('afterStep', () => {
    // The frame that was running when the measure began is not whole.
    const now = performance.now()
    for (const entry of systems.values()) {
      if (last !== null) {
        entry.total += entry.current
        entry.longest = Math.max(entry.longest, entry.current)
      }
      entry.current = 0
    }
    if (last !== null)
      intervals.push(now - last)
    last = now
  })]

  try {
    await new Promise(resolve => setTimeout(resolve, seconds * 1000))
  }
  finally {
    for (const stop of stops)
      stop()
    functions = stopFunctions()
    if (isHeld && !engine.isDestroyed)
      driver.hold()
  }
  if (intervals.length === 0)
    throw new Error(`The browser has not shown two frames in ${seconds} seconds. Is the page in front? If the game is that slow, measure for longer`)

  const count = intervals.length
  const sum = intervals.reduce((total, interval) => total + interval, 0)
  const sorted = intervals.toSorted((a, b) => a - b)
  const slowest = [...systems].map(([{ name }, { total, longest }]) => ({ name, average: total / count, longest })).sort((a, b) => b.average - a.average)
  const canvas = engine.context.view?.canvas
  const name = getCardName(engine)
  const note = name && SOFTWARE.test(name)
    ? 'This browser draws without a graphics card: these numbers say nothing about a computer that has one'
    : card.count === 0 && card.isUnknown ? 'This browser does not tell how long the graphics card works. Chrome and Edge do on many computers' : undefined

  return {
    seconds,
    framesPerSecond: Math.round(1000 * count / sum),
    frame: { average: round(sum / count), most: round(sorted[Math.min(count - 1, Math.floor(count * 0.95))]), longest: round(sorted[count - 1]) },
    graphicsCard: {
      ...name && { name },
      average: card.count > 0 ? round(card.total / card.count) : null,
      ...passes.size > 0 && { passes: Object.fromEntries([...passes].map(([pass, time]) => [pass, round(time / card.count)])) },
      ...note && { note },
    },
    systems: {
      average: round(slowest.reduce((total, { average }) => total + average, 0)),
      slowest: Object.fromEntries(slowest.slice(0, MAX_SYSTEMS).map(({ name, average, longest }) => [name, { average: round(average), longest: round(longest) }])),
    },
    functions: await functions,
    nodeCount: driver.list({ limit: 0 }).total,
    ...canvas && { pixels: `${canvas.width} x ${canvas.height}` },
    ...engine.isPaused && { isPaused: true },
  }
}

function getCardName(engine: Engine): string | undefined {
  // The context that the renderer has made. A canvas that is drawn in another way gives null.
  const gl = engine.context.view?.canvas.getContext?.('webgl2')
  const names = gl?.getExtension('WEBGL_debug_renderer_info')
  return gl ? String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : undefined
}
