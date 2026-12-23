import type { EngineView } from '@ineka/engine'
import { createNode, Engine } from '@ineka/engine'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { countWork, watchFrames } from '../src'
import { groupName } from '../src/work'

/** What a renderer uses of WebGL, with the values of the browser. */
class Gl {
  TRIANGLES = 4
  TRIANGLE_STRIP = 5
  LINES = 1
  RGBA = 6408
  RGB = 6407
  UNSIGNED_BYTE = 5121
  HALF_FLOAT = 5131
  UNSIGNED_SHORT_5_6_5 = 33635
  multi = { multiDrawElementsWEBGL: vi.fn() }
  drawn = vi.fn()
  drawElements(..._: number[]): void { this.drawn() }
  drawArrays(..._: number[]): void { this.drawn() }
  drawElementsInstanced(..._: number[]): void { this.drawn() }
  useProgram(_: object | null): void {}
  bufferData(..._: any[]): void {}
  bufferSubData(..._: any[]): void {}
  texImage2D(..._: any[]): void {}
  texSubImage2D(..._: any[]): void {}
  shaderSource(..._: any[]): void {}
  attachShader(..._: any[]): void {}
  linkProgram(..._: any[]): void {}
  getExtension(name: string): object | null { return name === 'WEBGL_multi_draw' ? this.multi : null }
}

let engine: Engine
let gl: Gl
let trace: { pass: string, object: string, stop: () => void }
let clock: number

beforeEach(() => {
  engine = new Engine()
  gl = new Gl()
  trace = { pass: '', object: '', stop: vi.fn() }
  engine.context.view = { canvas: { getContext: (kind: string) => kind === 'webgl2' ? gl : null }, traceDraws: () => trace } as unknown as EngineView
  clock = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
})

function draw(pass: string, object: string, run: () => void): void {
  Object.assign(trace, { pass, object })
  run()
  Object.assign(trace, { pass: '', object: '' })
}

describe('the work of the graphics card', () => {
  it('counts each pass, for one frame, with the heaviest models first', () => {
    const [ground, rock] = [{}, {}]
    engine.addSystem('render', () => {
      draw('mirror', 'ground', () => {
        gl.useProgram(ground)
        gl.drawElements(gl.TRIANGLES, 600)
      })
      draw('mirror', 'Rock.001', () => {
        gl.useProgram(rock)
        gl.drawElements(gl.TRIANGLES, 30)
      })
      draw('mirror', 'Rock.002', () => {
        gl.useProgram(rock)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 12)
      })
      draw('scene', 'creature', () => {
        gl.useProgram(ground)
        gl.bufferSubData(1, 0, new Float32Array(100), 0, 25)
        gl.drawElementsInstanced(gl.TRIANGLES, 36, 5123, 0, 50)
        gl.drawArrays(gl.LINES, 0, 8)
      })
      draw('scene', 'forest', () => {
        gl.useProgram(rock)
        gl.multi.multiDrawElementsWEBGL(gl.TRIANGLES, [0, 30, 60], 1, 5123, [0, 0, 0], 0, 2)
      })
    })
    const counter = countWork(engine)!
    engine.step(0)
    engine.step(16)
    const { frames, passes, ...total } = counter.stop()
    expect(frames).toBe(2)
    expect(total).toEqual({ drawCalls: 6, triangles: 850, programChanges: 4, sentBytes: 100 })
    expect(passes).toEqual([
      { name: 'mirror', drawCalls: 3, triangles: 220, programChanges: 2, sentBytes: 0, models: [{ name: 'ground', drawCalls: 1, triangles: 200 }, { name: 'Rock', drawCalls: 2, triangles: 20 }] },
      { name: 'scene', drawCalls: 3, triangles: 630, programChanges: 2, sentBytes: 100, models: [{ name: 'creature', drawCalls: 2, triangles: 600 }, { name: 'forest', drawCalls: 1, triangles: 30 }] },
    ])
  })

  it('leaves the context as it was, also when two tools count and the first one stops first', () => {
    const properties = Object.keys(gl)
    const [first, second] = [countWork(engine)!, countWork(engine)!]
    engine.addSystem('render', () => gl.drawElements(gl.TRIANGLES, 3))
    engine.step(0)
    expect(first.stop().drawCalls).toBe(1)
    engine.step(16)
    expect(second.stop()).toMatchObject({ frames: 2, drawCalls: 1 })
    expect(gl.drawn).toHaveBeenCalledTimes(2)
    // What is left of the first one does nothing more.
    expect(trace.stop).toHaveBeenCalledTimes(2)
    countWork(engine)!.stop()
    const other = new Gl()
    engine.context.view = { canvas: { getContext: () => other } } as unknown as EngineView
    countWork(engine)!.stop()
    expect(Object.keys(other)).toEqual(properties)
  })

  it('knows the size of what is sent', () => {
    const measure = (send: () => void): number => {
      const counter = countWork(engine)!
      send()
      return counter.stop().sentBytes
    }
    expect(measure(() => gl.bufferData(1, 5000, 2))).toBe(0)
    expect(measure(() => gl.bufferData(1, new Float32Array(10), 2))).toBe(40)
    expect(measure(() => gl.bufferSubData(1, 0, new Float32Array(10), 4))).toBe(24)
    // Only room, then an image of the page, and a part of an array.
    expect(measure(() => gl.texImage2D(1, 0, gl.RGBA, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, null))).toBe(0)
    expect(measure(() => gl.texImage2D(1, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, { naturalWidth: 10, naturalHeight: 5, width: 1, height: 1 }))).toBe(200)
    expect(measure(() => gl.texSubImage2D(1, 0, 0, 0, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, { width: 10, height: 5 }))).toBe(100)
    expect(measure(() => gl.texSubImage2D(1, 0, 0, 0, 2, 2, gl.RGBA, gl.HALF_FLOAT, new Uint16Array(1000)))).toBe(32)
  })

  it('groups the copies that 3D tools have numbered', () => {
    expect(['Tree.001', 'Tree_12', 'Tree001', 'Level2', 'Tower/ring.003', '12'].map(groupName)).toEqual(['Tree', 'Tree', 'Tree', 'Level2', 'Tower/ring', '12'])
  })

  it('counts nothing without WebGL', () => {
    engine.context.view = { canvas: { getContext: () => null } } as unknown as EngineView
    expect(countWork(engine)).toBeNull()
    delete engine.context.view
    expect(countWork(engine)).toBeNull()
  })
})

describe('the long frames', () => {
  let job = (): void => {}

  /** Runs frames of 16 ms, with what happens in one of them. */
  function run(count: number, happen: () => void = () => {}, wait: number = 14): void {
    for (let i = 0; i < count; i++) {
      clock += i === 0 ? wait : 14
      job = i === 0 ? happen : () => {}
      engine.step(clock)
    }
  }

  beforeEach(() => {
    engine.addSystem('step', () => {
      clock += 1
    }, { name: 'walk' })
    engine.addSystem('render', () => {
      clock += 1
      job()
    }, { name: 'three' })
  })

  it('says what happened in them, and nothing of the usual ones', () => {
    const watch = watchFrames(engine)
    run(60)
    expect(watch.getLongest(5)).toEqual([])

    const start = clock
    run(20, () => draw('', 'Boss.001', () => {
      const [program, shader] = [{}, {}]
      gl.shaderSource(shader, '#version 300 es\n#define SHADER_TYPE MeshPhysicalMaterial\n#define SHADER_NAME \nvoid main() {}')
      gl.attachShader(program, shader)
      gl.linkProgram(program)
      gl.bufferData(1, new Uint8Array(3 * 1024 ** 2), 2)
      clock += 80
    }))
    run(20, () => {
      for (let i = 0; i < 200; i++)
        createNode(engine)
      clock += 40
    })
    run(20, () => {}, 100)
    expect(watch.getLongest(5, start)).toEqual([
      { duration: 102, time: expect.any(Number), reasons: [] },
      { duration: 96, time: start + 96, reasons: ['1 new shader: MeshPhysicalMaterial for Boss', '3.0 MB sent to the graphics card, mostly for Boss', 'system three: 81 ms, usually 1'] },
      { duration: 56, time: expect.any(Number), reasons: ['200 nodes created', 'system three: 41 ms, usually 1'] },
    ])
    expect(watch.getLongest(1, start)).toHaveLength(1)
    expect(watch.getLongest(5, clock)).toEqual([])

    watch.stop()
    run(5, () => {}, 200)
    expect(watch.getLongest(5)).toHaveLength(3)
    expect([engine.systemListeners, engine.graphicsListeners]).toEqual([[], []])
    expect(engine.hasListeners('beforeStep') || engine.hasListeners('afterStep') || engine.hasListeners('nodeCreated')).toBe(false)
    expect(Object.keys(gl)).toEqual(Object.keys(new Gl()))
  })

  it('finds the frame that has kept the graphics card busy for a later one', () => {
    const watch = watchFrames(engine)
    const [{ profiler }] = engine.graphicsListeners
    const tell = (total: number, time: number): void => profiler({ total, time, passes: new Map() })
    run(60, () => {})
    for (let i = 0; i < 10; i++)
      tell(8, clock)
    let drawnAt = 0
    run(3, () => draw('', 'Poster', () => {
      drawnAt = clock
      gl.bufferData(1, new Uint8Array(1024 ** 2), 2)
    }))
    run(3, () => {}, 90)
    tell(80, drawnAt)
    expect(watch.getLongest(1)).toMatchObject([{ duration: 92, reasons: ['graphics card: 80 ms for a frame just before (1.0 MB sent to the graphics card, mostly for Poster), usually 8'] }])
    watch.stop()
  })

  it('takes the garbage collector for a probable reason, unless it runs all the time', () => {
    let collect = (): void => {}
    vi.stubGlobal('FinalizationRegistry', class {
      constructor(callback: () => void) { collect = callback }
      register(): void {}
    })
    const watch = watchFrames(engine)
    run(60)
    run(1, () => clock += 50)
    // It is told a bit after.
    clock += 1
    collect()
    run(10)
    expect(watch.getLongest(1)[0].reasons).toEqual(['system three: 51 ms, usually 1', 'the garbage collector ran, probably for a part of it'])
    expect(watch.collectionCount).toBe(1)
    for (let i = 0; i < 80; i++) {
      run(1)
      collect()
    }
    expect(watch.getLongest(1)[0].reasons).toEqual(['system three: 51 ms, usually 1'])
    watch.stop()
    vi.unstubAllGlobals()
  })
})
