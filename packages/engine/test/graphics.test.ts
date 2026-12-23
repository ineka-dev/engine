import type { GraphicsTiming } from '../src'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Engine, GraphicsTimer } from '../src'

/** A graphics card whose results come when the test says so. Drawing moves its clock. */
function createCard() {
  const results = new Map<object, number>()
  let current: object | null = null
  let ready = new Set<object>()
  const card = {
    isDisjoint: false,
    isLost: false,
    queries: new Set<object>(),
    draw: (milliseconds: number) => current && results.set(current, results.get(current)! + milliseconds * 1e6),
    finish: () => void (ready = new Set(results.keys())),
    gl: {
      QUERY_RESULT: 1,
      QUERY_RESULT_AVAILABLE: 2,
      getExtension: vi.fn((_: string): object | null => ({ TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 })),
      isContextLost: () => card.isLost,
      getParameter: () => card.isDisjoint,
      createQuery: () => {
        const query = {}
        card.queries.add(query)
        return query
      },
      deleteQuery: (query: object) => card.queries.delete(query),
      beginQuery: (_: number, query: object) => {
        // A browser refuses it too.
        expect(current).toBeNull()
        current = query
        ready.delete(query)
        results.set(query, 0)
      },
      endQuery: () => {
        expect(current).not.toBeNull()
        current = null
      },
      getQueryParameter: (query: object, what: number) => what === 2 ? ready.has(query) : results.get(query),
    },
  }
  return card
}

let engine: Engine
let card: ReturnType<typeof createCard>
let timer: GraphicsTimer
let timings: ({ total: number, passes: Record<string, number> } | null)[]

beforeEach(() => {
  engine = new Engine()
  card = createCard()
  timer = new GraphicsTimer(engine, () => card.gl)
  timings = []
})

function measure(passes = true, to = timings): () => void {
  return engine.measureGraphics((timing: GraphicsTiming | null) => {
    to.push(timing && { total: timing.total, passes: Object.fromEntries(timing.passes) })
  }, { passes })
}

describe('the graphics timer', () => {
  it('only draws when nobody measures', () => {
    const draw = vi.fn(() => timer.measurePass('shadows', () => card.draw(1)))
    timer.measureFrame(draw)
    expect(draw).toHaveBeenCalledTimes(1)
    expect(card.gl.getExtension).not.toHaveBeenCalled()
    expect(card.queries.size).toBe(0)
  })

  it('gives the time of each pass once it is known, and uses its queries again', () => {
    measure()
    const draw = (): void => {
      card.draw(1)
      timer.measurePass('light', () => {
        card.draw(2)
        timer.measurePass('shadows', () => card.draw(4))
        card.draw(8)
      })
      timer.measurePass('shadows', () => card.draw(16))
    }
    timer.measureFrame(draw)
    timer.measureFrame(draw)
    expect(timings).toEqual([])
    card.finish()
    timer.measureFrame(draw)
    // Each one without what it holds, and with all the times it was drawn.
    expect(timings).toEqual(Array.from({ length: 2 }, () => ({ total: 31, passes: { light: 10, shadows: 20 } })))
    const { size } = card.queries
    for (let i = 0; i < 5; i++) {
      card.finish()
      timer.measureFrame(draw)
    }
    expect(timings).toHaveLength(7)
    expect(card.queries.size).toBe(size)
  })

  it('stops measuring when the card is too late, and frees everything at the end', () => {
    const stop = measure()
    for (let i = 0; i < 50; i++)
      timer.measureFrame(() => card.draw(1))
    expect(card.queries.size).toBe(10)
    stop()
    timer.measureFrame(() => card.draw(1))
    expect(card.queries.size).toBe(0)
  })

  it('measures the whole frame with one query when nobody asks for the passes', () => {
    measure(false)
    const draw = (): void => {
      card.draw(1)
      timer.measurePass('shadows', () => card.draw(4))
    }
    timer.measureFrame(draw)
    expect(card.queries.size).toBe(1)

    // The editor opens and closes: the game goes on, and each one only gets the frames that it has asked for.
    const others: typeof timings = []
    const stop = measure(true, others)
    timer.measureFrame(draw)
    card.finish()
    timer.measureFrame(draw)
    expect(timings).toEqual([{ total: 5, passes: {} }, { total: 5, passes: { shadows: 4 } }])
    expect(others).toEqual([{ total: 5, passes: { shadows: 4 } }])
    stop()
    card.finish()
    timer.measureFrame(draw)
    card.finish()
    timer.measureFrame(draw)
    expect(timings.slice(2)).toEqual([{ total: 5, passes: { shadows: 4 } }, { total: 5, passes: {} }])
    expect(others).toHaveLength(1)
  })

  it('says when the browser does not tell, or when the renderer does not use WebGL', () => {
    measure()
    card.gl.getExtension.mockReturnValue(null)
    timer.measureFrame(() => timer.measurePass('shadows', () => {}))
    new GraphicsTimer(engine, () => undefined).measureFrame(() => {})
    expect(timings).toEqual([null, null])
  })

  it('leaves out what the card says is wrong, and what was lost', () => {
    measure()
    timer.measureFrame(() => card.draw(1))
    card.finish()
    card.isDisjoint = true
    timer.measureFrame(() => card.draw(2))
    card.isDisjoint = false
    card.isLost = true
    timer.measureFrame(() => card.draw(3))
    card.isLost = false
    card.finish()
    timer.measureFrame(() => card.draw(4))
    expect(timings.map(timing => timing?.total)).toEqual([3])
  })

  it('knows the pass that is drawn, also when nobody measures', () => {
    const passes: string[] = []
    const look = (): unknown => passes.push(timer.pass)
    timer.measureFrame(() => {
      timer.measurePass('light', () => {
        timer.measurePass('shadows', look)
        look()
      })
      look()
    })
    expect(passes).toEqual(['shadows', 'light', ''])
  })

  it('goes on after an error in the game', () => {
    measure()
    const fail = (): void => timer.measurePass('shadows', () => {
      throw new Error('from the game')
    })
    expect(() => timer.measureFrame(fail)).toThrow('from the game')
    timer.measureFrame(() => card.draw(1))
    card.finish()
    timer.measureFrame(() => {})
    expect(timings.map(timing => timing?.total)).toEqual([0, 1])
  })
})
