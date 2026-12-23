import type { EngineView, System } from '@ineka/engine'
import { createNode, Engine } from '@ineka/engine'
import { drive } from '@ineka/test'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Hints } from '../src/page/hints'
import { measurePerformance } from '../src/page/performance'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  vi.stubGlobal('document', { visibilityState: 'visible', querySelector: () => ({}) })
  vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => setTimeout(() => callback(performance.now()), 16))
  vi.stubGlobal('cancelAnimationFrame', clearTimeout)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('says each hint once, when there is a game', async () => {
  const say = vi.spyOn(console, 'info').mockImplementation(() => {})
  const hints = new Hints()
  hints.setProject(['No AGENTS.md'])
  expect(say).not.toHaveBeenCalled()

  const engine = new Engine()
  hints.setEngine(engine)
  expect(say.mock.calls).toEqual([['[ineka] No AGENTS.md']])
  engine.run()
  await vi.advanceTimersByTimeAsync(2000)
  expect(say).toHaveBeenCalledTimes(2)
  expect(say.mock.lastCall![0]).toContain('@ineka/editor')
  expect(hints.list(engine)).toHaveLength(2)

  // The server has started again, and so has the game.
  hints.setProject(['No AGENTS.md'])
  engine.stop()
  engine.run()
  await vi.advanceTimersByTimeAsync(2000)
  expect(say).toHaveBeenCalledTimes(2)
  engine.destroy()
})

it('has no hint for a game with the editor, even when it comes late, nor when they are turned off', async () => {
  const say = vi.spyOn(console, 'info').mockImplementation(() => {})
  const hints = new Hints()
  const engine = new Engine()
  hints.setEngine(engine)
  engine.run()
  await vi.advanceTimersByTimeAsync(2000)
  expect(hints.list(engine)).toEqual([])
  engine.destroy()

  const other = new Engine()
  hints.setProject([])
  hints.setEngine(other)
  other.run()
  await vi.advanceTimersByTimeAsync(500)
  other.use({ id: 'editor', install() {} })
  await vi.advanceTimersByTimeAsync(2000)
  expect(hints.list(other)).toEqual([])
  expect(say).not.toHaveBeenCalled()
  other.destroy()
})

it('measures a game that runs', async () => {
  const engine = new Engine()
  createNode(engine)
  // What the systems take, on top of the time between the frames.
  let clock = 0
  const { now } = performance
  vi.spyOn(performance, 'now').mockImplementation(() => now.call(performance) + clock)
  const work = (name: string, milliseconds: number): System => engine.addSystem('step', () => {
    clock += milliseconds
  }, { name })
  work('slow', 4)
  work('fast', 1)
  engine.run()
  // The editor is open.
  const profiler = vi.fn()
  engine.measureSystems(profiler)

  const driver = drive(engine)
  const measured = measurePerformance({ driver, seconds: 1 })
  await vi.advanceTimersByTimeAsync(1000)
  const report = await measured
  expect(Object.keys(report.systems.slowest).slice(0, 2)).toEqual(['slow', 'fast'])
  expect(report.systems.slowest.slow).toEqual({ average: 4, longest: 4 })
  expect(report.systems.average).toBe(5)
  expect(report.framesPerSecond).toBeGreaterThan(40)
  expect(report.nodeCount).toBe(driver.summarize().nodeCount)
  expect(report.graphicsCard).toEqual({ average: null })
  expect(profiler).toHaveBeenCalled()
  expect(engine.systemListeners).toEqual([{ profiler }])
  expect(engine.graphicsListeners).toEqual([])
  engine.destroy()
})

it('says what each pass draws, and what happened in the longest frames', async () => {
  const engine = new Engine()
  const trace = { pass: '', object: '', stop: vi.fn() }
  const gl = { TRIANGLES: 4, RENDERER: 1, drawElements(..._: number[]) {}, linkProgram(_: object) {}, bufferData(..._: unknown[]) {}, getExtension: () => null, getParameter: () => 'Test card' }
  engine.context.view = { canvas: { width: 80, height: 60, getContext: () => gl }, traceDraws: () => trace } as unknown as EngineView
  let clock = 0
  const { now } = performance
  vi.spyOn(performance, 'now').mockImplementation(() => now.call(performance) + clock)
  let frame = 0
  engine.addSystem('render', () => {
    for (const [pass, object, count] of [['mirror', 'ground', 3000], ['mirror', 'flower', 3], ['scene', 'Rock.001', 300], ['scene', 'Rock.002', 300]] as const) {
      Object.assign(trace, { pass, object })
      gl.drawElements(gl.TRIANGLES, count)
    }
    Object.assign(trace, { pass: '', object: 'Boss' })
    gl.bufferData(1, new Uint8Array(2048))
    if (++frame === 40) {
      gl.linkProgram({})
      clock += 100
    }
  }, { name: 'three' })
  engine.run()

  const measured = measurePerformance({ driver: drive(engine), seconds: 1 })
  await vi.advanceTimersByTimeAsync(2100)
  const { graphicsCard, longestFrames } = await measured
  expect(graphicsCard).toEqual({
    name: 'Test card',
    average: null,
    drawCalls: 4,
    triangles: 1201,
    programChanges: 0,
    sentKilobytes: 2,
    passes: {
      'mirror': { drawCalls: 2, triangles: 1001, programChanges: 0, sentKilobytes: 0, heaviest: [{ name: 'ground', drawCalls: 1, triangles: 1000 }] },
      'scene': { drawCalls: 2, triangles: 200, programChanges: 0, sentKilobytes: 0, heaviest: [{ name: 'Rock', drawCalls: 2, triangles: 200 }] },
      '(outside of the passes)': { drawCalls: 0, triangles: 0, programChanges: 0, sentKilobytes: 2 },
    },
  })
  expect(longestFrames).toEqual([{ milliseconds: expect.closeTo(116, 0), afterSeconds: expect.any(Number), why: ['1 new shader: unnamed for Boss', 'system three: 100 ms, usually 0'] }])
  engine.destroy()
})

it('gives back a game that waits for an agent as it was', async () => {
  const engine = new Engine()
  engine.run()
  const driver = drive(engine)
  driver.hold()
  const measured = measurePerformance({ driver, seconds: 1 })
  expect(engine.isRunning).toBe(true)
  await vi.advanceTimersByTimeAsync(1000)
  expect((await measured).framesPerSecond).toBeGreaterThan(40)
  expect(driver.isHeld).toBe(true)
  engine.destroy()
})

it('explains why it cannot measure', async () => {
  const engine = new Engine()
  await expect(measurePerformance({ driver: drive(engine) })).rejects.toThrow('engine.run()')
  vi.stubGlobal('document', { visibilityState: 'hidden' })
  await expect(measurePerformance({ driver: drive(engine) })).rejects.toThrow('hidden')
})
