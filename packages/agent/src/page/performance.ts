import type { Engine, GraphicsTiming, System } from '@ineka/engine'
import type { DrawWork, FrameWatch, GameDriver, ModelWork, WorkReport } from '@ineka/test'
import { countWork, watchFrames } from '@ineka/test'

/** What is drawn for one frame. */
interface Drawn {
  drawCalls: number
  triangles: number
  programChanges: number
  sentKilobytes: number
  /** What has the most triangles, by its name. */
  heaviest?: ModelWork[]
}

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
    note?: string
  } & Partial<Drawn> & {
    /** The parts of the frame that the game has named. */
    passes?: Record<string, { milliseconds?: number } & Partial<Drawn>>
  }
  systems: {
    /** All of them, per frame, in milliseconds. */
    average: number
    slowest: Record<string, { average: number, longest: number }>
  }
  /** Much longer than the others, the longest first, with what happened in them. */
  longestFrames?: { milliseconds: number, afterSeconds: number, why: string[] }[]
  /** How often the garbage collector ran, at least. */
  collectionsPerSecond?: number
  nodeCount: number
  /** The size of the canvas, in pixels. */
  pixels?: string
  isPaused?: true
}

const MAX_SYSTEMS = 12
const MAX_MODELS = 5
const MAX_LONG_FRAMES = 3
/** The work is counted after the time was measured, because counting takes time too. */
const COUNTED_FRAMES = 10
const MAX_COUNTING = 1000
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i

const round = (value: number): number => Math.round(value * 100) / 100

/** Measures the game while it runs on its clock. What was already measuring, such as the editor, goes on. */
export async function measurePerformance({ driver, seconds = 2 }: { driver: GameDriver, seconds?: number }): Promise<PerformanceReport> {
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
  const watch = watchFrames(engine)
  const start = performance.now()
  let stops = [engine.measureSystems(measureSystem), engine.measureGraphics(measureCard, { passes: true }), engine.on('afterStep', () => {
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
  const stopMeasuring = (): void => {
    for (const stop of [...stops, () => watch.stop()])
      stop()
    stops = []
  }

  let work: WorkReport | null
  try {
    await new Promise(resolve => setTimeout(resolve, seconds * 1000))
    stopMeasuring()
    work = await countFrames(engine)
  }
  finally {
    stopMeasuring()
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
      ...note && { note },
      ...work && describeWork(work),
      ...describePasses(work, new Map([...passes].map(([pass, time]) => [pass, time / card.count]))),
    },
    systems: {
      average: round(slowest.reduce((total, { average }) => total + average, 0)),
      slowest: Object.fromEntries(slowest.slice(0, MAX_SYSTEMS).map(({ name, average, longest }) => [name, { average: round(average), longest: round(longest) }])),
    },
    ...describeLongFrames(watch, start, seconds),
    nodeCount: driver.list({ limit: 0 }).total,
    ...canvas && { pixels: `${canvas.width} x ${canvas.height}` },
    ...engine.isPaused && { isPaused: true },
  }
}

/** Counts a few frames, or none when the renderer does not use WebGL. */
async function countFrames(engine: Engine): Promise<WorkReport | null> {
  const counter = countWork(engine)
  if (!counter)
    return null
  let stop = (): void => {}
  await new Promise<void>((resolve) => {
    let count = 0
    const timeout = setTimeout(resolve, MAX_COUNTING)
    stop = engine.on('afterStep', () => {
      if (++count < COUNTED_FRAMES)
        return
      clearTimeout(timeout)
      resolve()
    })
  })
  stop()
  const work = counter.stop()
  return work.frames > 0 ? work : null
}

function describeWork({ drawCalls, triangles, programChanges, sentBytes }: DrawWork, models?: readonly ModelWork[]): Drawn {
  // What is almost nothing next to the rest only makes the answer longer.
  const heaviest = models?.filter((model, index) => index < MAX_MODELS && model.triangles > triangles / 100)
  return {
    drawCalls,
    triangles,
    programChanges,
    sentKilobytes: Math.round(sentBytes / 1024),
    ...heaviest?.length && { heaviest },
  }
}

function describePasses(work: WorkReport | null, times: ReadonlyMap<string, number>): Pick<PerformanceReport['graphicsCard'], 'passes' | 'heaviest'> {
  const counted = new Map(work?.passes.map(pass => [pass.name, pass]))
  const names = [...new Set([...counted.keys(), ...times.keys()])]
  if (names.every(name => name === '')) {
    const { heaviest } = work?.passes[0] ? describeWork(work.passes[0], work.passes[0].models) : {}
    return heaviest ? { heaviest } : {}
  }
  const describe = (name: string): Partial<Drawn> & { milliseconds?: number } => {
    const [time, pass] = [times.get(name), counted.get(name)]
    return { ...time !== undefined && { milliseconds: round(time) }, ...pass && describeWork(pass, pass.models) }
  }
  return { passes: Object.fromEntries(names.map(name => [name || '(outside of the passes)', describe(name)])) }
}

function describeLongFrames(watch: FrameWatch, start: number, seconds: number): Pick<PerformanceReport, 'longestFrames' | 'collectionsPerSecond'> {
  const longest = watch.getLongest(MAX_LONG_FRAMES)
  return {
    ...longest.length > 0 && {
      longestFrames: longest.map(({ duration, time, reasons }) => ({
        milliseconds: round(duration),
        afterSeconds: round((time - start) / 1000),
        why: reasons.length > 0 ? [...reasons] : ['nothing that can be seen from the page: the graphics card was late, or the browser or the computer did something else'],
      })),
    },
    ...watch.collectionCount > 0 && { collectionsPerSecond: round(watch.collectionCount / seconds) },
  }
}

function getCardName(engine: Engine): string | undefined {
  // The context that the renderer has made. A canvas that is drawn in another way gives null.
  const gl = engine.context.view?.canvas.getContext?.('webgl2')
  const names = gl?.getExtension('WEBGL_debug_renderer_info')
  return gl ? String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : undefined
}
