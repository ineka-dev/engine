import type { Engine } from '@ineka/engine'
import type { FunctionsReport, Recording, Trace } from '../functions'
import { explainFunctions } from '../functions'

/** The profiler that a page can use on itself, in Chrome and Edge: https://wicg.github.io/js-self-profiling */
interface PageProfiler {
  stop: () => Promise<{
    resources: string[]
    frames: { name: string, resourceId?: number, line?: number, column?: number }[]
    stacks: { frameId: number, parentId?: number }[]
    samples: { timestamp: number, stackId?: number }[]
  }>
}

declare const Profiler: (new (options: { sampleInterval: number, maxBufferSize: number }) => PageProfiler) | undefined

/** The browser rounds it up to what it can do, which is 10 or 16. */
const INTERVAL = 10
const MAX_SAMPLES = 20_000

/**
 * Looks at which function runs, again and again, until the function that it returns is called.
 * With `hasDebugger`, somebody else looks: it only says when the systems ran.
 */
export function startFunctions(engine: Engine, hasDebugger: boolean): () => Promise<FunctionsReport | Recording | string> {
  const profiler = hasDebugger ? null : startProfiler()
  if (typeof profiler === 'string')
    return async () => profiler

  const runs: [number, number, string][] = []
  let frameCount = 0
  const start = performance.now()
  const stops = [
    engine.measureSystems(({ name }, duration) => {
      const end = performance.now()
      runs.push([end - duration, end, name])
    }),
    engine.on('afterStep', () => void frameCount++),
  ]
  return async () => {
    for (const stop of stops)
      stop()
    const recording: Recording = { start, end: performance.now(), runs, frameCount: Math.max(1, frameCount) }
    if (!profiler)
      return recording
    try {
      return await explainFunctions(toTrace(await profiler.stop()), recording, getBase())
    }
    catch (error) {
      return `The functions could not be measured: ${(error as Error).message}`
    }
  }
}

/** The profiler, or why there is none. */
function startProfiler(): PageProfiler | string {
  if (typeof Profiler === 'undefined')
    return 'This browser does not tell which functions run. Chrome and Edge do'
  try {
    return new Profiler({ sampleInterval: INTERVAL, maxBufferSize: MAX_SAMPLES })
  }
  catch {
    return 'The browser only tells which functions run when the page comes with the header "Document-Policy: js-profiling". inekaAgent() adds it to the pages of Vite: load the page again, or send it yourself if your own server gives the page'
  }
}

function toTrace({ resources, frames, stacks, samples }: Awaited<ReturnType<PageProfiler['stop']>>): Trace {
  return {
    functions: frames.map(({ name, resourceId, line, column }) => ({ name, ...resourceId !== undefined && { url: resources[resourceId], line, column } })),
    stacks: stacks.map(({ frameId, parentId }) => ({ function: frameId, parent: parentId })),
    samples: samples.map(({ timestamp, stackId }) => ({ time: timestamp, stack: stackId })),
  }
}

/** The `base` of the configuration of Vite. */
function getBase(): string {
  return (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
}
