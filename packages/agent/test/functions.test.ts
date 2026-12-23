import type { Recording, Trace } from '../src/functions'
import type { CpuProfile } from '../src/server/debugger'
import { Engine } from '@ineka/engine'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { explainFunctions } from '../src/functions'
import { startFunctions } from '../src/page/functions'
import { measureWithDebugger, readProfile } from '../src/server/debugger'
import { Pages } from '../src/server/pages'
import { addProfiling } from '../src/server/policy'
import { locate } from '../src/sources'

const HOST = 'http://localhost:3000'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function serve(files: Record<string, unknown>): void {
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
    const file = files[String(url)]
    if (file === undefined)
      throw new Error('There is no such file')
    return { text: async () => String(file), json: async () => file }
  }))
}

/** The mappings of a source map: for each line, `[column, source, line, column]` from 0. */
function encode(lines: number[][][]): string {
  const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const last = [0, 0, 0, 0]
  return lines.map((segments) => {
    last[0] = 0
    return segments.map(segment => segment.map((value, index) => {
      const change = value - last[index]
      last[index] = value
      let left = change < 0 ? -change << 1 | 1 : change << 1
      let text = ''
      do {
        text += digits[left & 31 | (left > 31 ? 32 : 0)]
        left >>>= 5
      } while (left > 0)
      return text
    }).join('')).join(',')
  }).join(';')
}

describe('the place of a function', () => {
  it('is in the file of the developer', async () => {
    serve({
      [`${HOST}/play/src/main.ts?t=1`]: 'code\n//# sourceMappingURL=main.map\n',
      [`${HOST}/play/src/main.map`]: {
        sources: ['main.ts', '../../../shared/list.ts'],
        sourcesContent: [`\n\n  render = () => {\n${'x'.repeat(80)}`, null],
        // Back and forth, as real ones are.
        mappings: encode([[[0, 1, 99, 4]], [[0, 0, 2, 0], [27, 0, 3, 16], [40, 1, 0, 0]], []]),
      },
      [`${HOST}/play/node_modules/.vite/deps/three.js`]: '//# sourceMappingURL=three.js.map',
      [`${HOST}/play/node_modules/.vite/deps/three.js.map`]: { sources: ['../../three/build/three.core.js'], mappings: 'AAAA' },
      [`${HOST}/play/@fs/home/me/pixi.js`]: 'no map',
    })
    const main = `${HOST}/play/src/main.ts?t=1`
    expect(await locate([
      { url: main, line: 2, column: 1 },
      { url: main, line: 2, column: 28 },
      { url: `${HOST}/play/node_modules/.vite/deps/three.js`, line: 1, column: 9 },
      { url: main, line: 2, column: 80 },
      { url: main, line: 3, column: 1 },
      { url: `${HOST}/play/@fs/home/me/pixi.js`, line: 7, column: 1 },
      { url: `${HOST}/play/@fs/C:/me/gone.js`, line: 8, column: 1 },
      { url: main, line: 1, column: 1 },
    ], '/play/')).toEqual([
      { at: 'src/main.ts:3', text: 'render = () => {' },
      { at: 'src/main.ts:4', text: `${'x'.repeat(60)}…` },
      { at: 'node_modules/three/build/three.core.js:1' },
      { at: '../../shared/list.ts:1' },
      { at: 'src/main.ts:3' },
      { at: '/home/me/pixi.js:7' },
      { at: 'C:/me/gone.js:8' },
      { at: '../../shared/list.ts:100' },
    ])
  })

  it('does not follow a file to another site', async () => {
    const url = 'https://cdn.example/lib.js'
    const files = { [url]: '//# sourceMappingURL=http://127.0.0.1:8080/secret.json', 'http://127.0.0.1:8080/secret.json': { sources: ['secret'], mappings: 'AAAA' } }
    serve(files)
    expect(await locate([{ url, line: 1, column: 1 }], '/')).toEqual([{ at: 'lib.js:1' }])
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

/** Stacks are written from the outside: `step > _runSystem > think`. Those of the game are in a file with their name. */
function record(samples: readonly (readonly [time: number, stack: string])[]): Trace {
  const functions: { name: string, url?: string, line: number, column: number }[] = []
  const stacks: { function: number, parent?: number }[] = []
  return {
    functions,
    stacks,
    samples: samples.map(([time, text]) => {
      let stack: number | undefined
      for (const name of text ? text.split(' > ') : []) {
        functions.push({ name, line: 1, column: 1, ...!name.startsWith('(') && { url: `${HOST}/src/${name}.ts` } })
        stacks.push({ function: functions.length - 1, parent: stack })
        stack = stacks.length - 1
      }
      return { time, stack }
    }),
  }
}

describe('the functions that take the time', () => {
  /** Ten frames of 16 ms: `think` runs for 4 ms, then `three` for 8 ms. */
  const recording: Recording = {
    start: 0,
    end: 160,
    frameCount: 10,
    runs: Array.from({ length: 10 }, (_, frame) => [[frame * 16, frame * 16 + 4, 'think'], [frame * 16 + 4, frame * 16 + 12, 'three']] as [number, number, string][]).flat(),
  }
  const each = (offset: number, stack: (frame: number) => string): [number, string][] => Array.from({ length: 10 }, (_, frame) => [frame * 16 + offset, stack(frame)])
  const inOrder = (...samples: [number, string][][]): [number, string][] => samples.flat().sort(([a], [b]) => a - b)
  const inSystem = 'step > _runSystem >'

  it('shares the time of each system between what was seen in it', async () => {
    serve({})
    const { byOwnTime, byTotalTime, note } = await explainFunctions(record(inOrder(
      each(1, () => `${inSystem} think > findClosest`),
      each(5, frame => `${inSystem} draw > render > ${frame < 5 ? 'project' : 'sort > findClosest'}`),
      each(6, () => `${inSystem} draw > update > update > add`),
      each(14, () => 'step > interpolate'),
    )), recording, '/')
    expect(byOwnTime).toEqual([
      // The only thing in `think`, and a quarter of `three`.
      { name: 'findClosest', at: 'src/findClosest.ts:1', own: 6, total: 6, systems: { think: 4, three: 2 }, samples: 15 },
      { name: 'add', at: 'src/add.ts:1', own: 4, total: 4, systems: { three: 4 }, samples: 10 },
      { name: 'interpolate', at: 'src/interpolate.ts:1', own: 4, total: 4, systems: { '(outside of the systems)': 4 }, samples: 10 },
      { name: 'project', at: 'src/project.ts:1', own: 2, total: 2, systems: { three: 2 }, samples: 5 },
    ])
    // Not `update` and `sort`, which only pass the work on, nor `think` and `draw`, which are the systems.
    expect(byTotalTime).toEqual([{ name: 'render', at: 'src/render.ts:1', total: 4, systems: { three: 4 }, samples: 10 }])
    expect(note).toMatch(/^From 40 samples, one each 4 ms\. .* sure\.$/)
  })

  it('says what the browser has lost, and leaves out what is not of the game', async () => {
    serve({})
    const { byOwnTime, note } = await explainFunctions(record(inOrder(
      each(1, frame => frame < 7 ? '' : `${inSystem} think`),
      each(5, () => `${inSystem} draw > (garbage collector)`),
      each(13, () => ''),
      each(14, () => '(the browser itself)'),
      // Just after the end of a system, on another clock.
      each(12.5, () => `${inSystem} draw > late`),
      // Before and after the measure.
      [[-5, 'step > early'], [170, 'step > after']],
    )), recording, '/')
    expect(byOwnTime).toEqual([{ name: '(garbage collector)', own: 8, total: 8, systems: { three: 8 }, samples: 10 }])
    expect(note).toContain('7 of the 10 samples of think')
    expect(note).not.toContain('of three')
  })

  it('says it when nothing takes long', async () => {
    const report = await explainFunctions(record(each(1, () => '')), { ...recording, runs: [] }, '/')
    expect(report).toMatchObject({ byOwnTime: [], byTotalTime: [], note: expect.stringMatching(/^No function was seen 5 times/) })
  })

  it('names the package, the last one of the path', async () => {
    serve({})
    const url = `${HOST}/node_modules/.pnpm/three@1/node_modules/@ineka/three/dist/index.js`
    const trace: Trace = { functions: [{ name: '', url, line: 5, column: 1 }], stacks: [{ function: 0 }], samples: each(1, () => '').map(([time]) => ({ time, stack: 0 })) }
    expect((await explainFunctions(trace, recording, '/')).byOwnTime[0]).toMatchObject({ name: '(anonymous)', package: '@ineka/three', at: 'node_modules/.pnpm/three@1/node_modules/@ineka/three/dist/index.js:5' })
  })
})

describe('the profiler of the page', () => {
  it('says why there is nothing', async () => {
    const engine = new Engine()
    expect(await startFunctions(engine, false)()).toContain('Chrome and Edge')
    vi.stubGlobal('Profiler', class {
      constructor() {
        throw new Error('JS profiling is disabled by Document Policy.')
      }
    })
    expect(await startFunctions(engine, false)()).toContain('Document-Policy: js-profiling')
    expect(engine.systemListeners).toEqual([])
  })

  it('finds a function that a system has called', async () => {
    serve({})
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    const engine = new Engine()
    const samples: [number, string][] = []
    // The names that the engine has here are the ones that the analysis looks for.
    function think(): void {
      const names = new Error('where').stack!.split('\n').slice(1).map(line => /at (?:\w+\.)*(\w+)/.exec(line)?.[1] ?? '')
      samples.push([clock + 1, names.toReversed().join(' > ')])
      clock += 2
    }
    engine.addSystem('step', think)
    vi.stubGlobal('Profiler', class {
      async stop() {
        const trace = record(samples)
        return {
          resources: trace.functions.map(({ url }) => url),
          frames: trace.functions.map(({ name }, resourceId) => ({ name, resourceId, line: 1, column: 1 })),
          stacks: trace.stacks.map(stack => ({ frameId: stack.function, parentId: stack.parent })),
          samples: trace.samples.map(({ time, stack }) => ({ timestamp: time, stackId: stack })),
        }
      }
    })
    const stop = startFunctions(engine, false)
    for (let i = 0; i < 6; i++) {
      engine.step(clock)
      clock += 14
    }
    expect(await stop()).toMatchObject({ byOwnTime: [{ name: 'think', own: 2, samples: 6, systems: { think: 2 } }], byTotalTime: [] })
    expect(engine.systemListeners).toEqual([])
  })

  it('only says when the systems ran for a debugger', async () => {
    const engine = new Engine()
    engine.addSystem('step', () => {}, { name: 'think' })
    const stop = startFunctions(engine, true)
    engine.step(0)
    expect(await stop()).toMatchObject({ frameCount: 1, runs: expect.arrayContaining([[expect.any(Number), expect.any(Number), 'think']]) })
  })
})

describe('the debugging port', () => {
  const callFrame = (functionName: string, url = ''): CpuProfile['nodes'][number]['callFrame'] => ({ functionName, url, lineNumber: 8, columnNumber: 27 })
  /** The page was opened after 1,000 ms on the clock of the browser. */
  const profile: CpuProfile = {
    startTime: 1_010_000,
    nodes: [
      { id: 1, callFrame: callFrame('(root)'), children: [2, 3, 5] },
      { id: 2, callFrame: callFrame('(idle)') },
      { id: 3, callFrame: callFrame('_runSystem', `${HOST}/engine.js`), children: [4] },
      { id: 4, callFrame: callFrame('think', `${HOST}/src/think.ts`) },
      { id: 5, callFrame: callFrame('(garbage collector)') },
    ],
    samples: [2, 4, 5],
    timeDeltas: [0, 500, 1500],
  }

  it('gives what a page would, on the same clock', () => {
    const { functions, stacks, samples } = readProfile(profile, 1000)
    expect(samples).toEqual([{ time: 10, stack: undefined }, { time: 10.5, stack: 3 }, { time: 12, stack: 4 }])
    expect(functions[3]).toEqual({ name: 'think', url: `${HOST}/src/think.ts`, line: 9, column: 28 })
    expect(functions[4]).toEqual({ name: '(garbage collector)' })
    expect(stacks[3]).toEqual({ function: 3, parent: 2 })
    expect(stacks[2].parent).toBeUndefined()
  })

  it('measures the tab that it sees, and never looks at the other sites', async () => {
    const connections: string[] = []
    vi.stubGlobal('WebSocket', class extends EventTarget {
      constructor(private readonly _url: string) {
        super()
        connections.push(_url)
        queueMicrotask(() => this.dispatchEvent(new Event('open')))
      }

      send(text: string) {
        const { id, method } = JSON.parse(text)
        const results: Record<string, unknown> = {
          'Runtime.evaluate': { result: { value: this._url.endsWith('/game') ? 1234.5 : 99 } },
          'Profiler.stop': { profile: { ...profile, samples: Array.from({ length: 10 }).fill(4), timeDeltas: Array.from({ length: 10 }).fill(500) } },
          'Performance.getMetrics': { metrics: [{ name: 'NavigationStart', value: 1 }] },
        }
        queueMicrotask(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ id, result: results[method] ?? {} }) })))
      }

      close() {
        connections.push('closed')
      }
    })
    serve({ 'http://127.0.0.1:9222/json/list': [
      { id: 'bank', type: 'page', url: 'https://bank.example/' },
      { id: 'worker', type: 'service_worker', url: `${HOST}/sw.js` },
      { id: 'old', type: 'page', url: `${HOST}/` },
      { id: 'game', type: 'page', url: `${HOST}/#level-2` },
    ] })
    const pages = new Pages()
    const client = { send: vi.fn((_: string, { id, args }: { id: number, args: object }) => {
      expect(args).toEqual({ port: 9222 })
      const functions: Recording = { start: 0, end: 20, frameCount: 1, runs: [[0, 20, 'think']] }
      pages.answer(client, id, { text: JSON.stringify({ seconds: 1, functions }) })
    }) } as any
    const info = { title: '', url: `${HOST}/`, isVisible: false, hasGame: true }
    pages.update(client, { ...info, openedAt: 1234.5 })
    // The same address in the browser that the developer plays in.
    const other = { send: vi.fn() } as any
    pages.update(other, { ...info, isVisible: true, openedAt: 77 })

    const { text } = await measureWithDebugger(pages, 9222, { port: 9222 }, '/')
    expect(JSON.parse(text)).toMatchObject({ seconds: 1, functions: { byOwnTime: [{ name: 'think', own: 20, samples: 10 }] } })
    expect(other.send).not.toHaveBeenCalled()
    expect(connections).toEqual(['ws://127.0.0.1:9222/devtools/page/old', 'closed', 'ws://127.0.0.1:9222/devtools/page/game', 'closed'])

    pages.remove(client)
    await expect(measureWithDebugger(pages, 9222, {}, '/')).rejects.toThrow('does not show the game')
    await expect(measureWithDebugger(pages, 9333, {}, '/')).rejects.toThrow('--remote-debugging-port=9333')
    await expect(measureWithDebugger(pages, '9222@evil.com', {}, '/')).rejects.toThrow('has to be the number')
  })
})

it('keeps the policy that the developer has written', () => {
  expect(addProfiling()).toEqual({ 'Document-Policy': 'js-profiling' })
  expect(addProfiling({ 'x-other': '1', 'document-policy': 'force-load-at-top' })).toEqual({ 'document-policy': 'force-load-at-top, js-profiling' })
  expect(addProfiling({ 'Document-Policy': 'js-profiling=?0' })).toEqual({})
})
