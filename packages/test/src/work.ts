import type { Engine } from '@ineka/engine'
import { getGl, onCall, onUpload } from './gl'

/** What the graphics card was asked to do. */
export interface DrawWork {
  /** The orders to draw. */
  drawCalls: number
  triangles: number
  /** How many times it had to take another shader. */
  programChanges: number
  /** What was sent for the vertices, the copies and the pictures. */
  sentBytes: number
}

export interface ModelWork {
  name: string
  drawCalls: number
  triangles: number
}

export interface PassWork extends DrawWork {
  /** As the game has named it, or an empty text for what is outside of the passes. */
  name: string
  /** What draws the most triangles, the heaviest first. Empty when the renderer does not tell what it draws. */
  models: ModelWork[]
}

export interface WorkReport extends DrawWork {
  /** How many frames were counted. All the numbers are for one frame. */
  frames: number
  passes: PassWork[]
}

const round = (value: number): number => Math.round(value * 10) / 10

/**
 * Counts what the graphics card is asked to do in the next frames, for a renderer that draws with
 * WebGL. It makes these frames a little slower: do not measure the time of the same ones.
 *
 * @example
 * ```ts
 * const counter = countWork(engine)
 * await nextFrames(10)
 * const work = counter?.stop()
 * ```
 *
 * @returns Null when nothing can be counted, as in WebGPU.
 */
export function countWork(engine: Engine): { stop: () => WorkReport } | null {
  const gl = getGl(engine)
  if (!gl)
    return null
  const trace = engine.context.view?.traceDraws?.()
  const passes = new Map<string, DrawWork & { models: Map<string, ModelWork> }>()
  let frames = 0
  let program: unknown

  const getPass = (): DrawWork & { models: Map<string, ModelWork> } => {
    const name = trace?.pass ?? ''
    let pass = passes.get(name)
    if (!pass)
      passes.set(name, pass = { drawCalls: 0, triangles: 0, programChanges: 0, sentBytes: 0, models: new Map() })
    return pass
  }
  const addDraw = (mode: number, count: number, copies: number = 1): void => {
    const pass = getPass()
    const triangles = countTriangles(gl, mode, count) * copies
    pass.drawCalls++
    pass.triangles += triangles
    const name = trace && groupName(trace.object)
    if (!name)
      return
    let model = pass.models.get(name)
    if (!model)
      pass.models.set(name, model = { name, drawCalls: 0, triangles: 0 })
    model.drawCalls++
    model.triangles += triangles
  }
  /** Many draws in one order: `counts` holds the vertices of each one. */
  const addDraws = (mode: number, counts: ArrayLike<number>, start: number, copies: ArrayLike<number> | null, copiesStart: number, length: number): void => {
    let vertices = 0
    for (let i = 0; i < length; i++)
      vertices += counts[start + i] * (copies ? copies[copiesStart + i] : 1)
    addDraw(mode, vertices)
  }

  // The same object that the renderer has.
  const multi = gl.getExtension('WEBGL_multi_draw')
  const instanced = gl.getExtension('ANGLE_instanced_arrays')
  const stops = [
    engine.on('afterStep', () => frames++),
    onCall(gl, 'drawArrays', ([mode, , count]) => addDraw(mode, count)),
    onCall(gl, 'drawElements', ([mode, count]) => addDraw(mode, count)),
    onCall(gl, 'drawRangeElements', ([mode, , , count]) => addDraw(mode, count)),
    onCall(gl, 'drawArraysInstanced', ([mode, , count, copies]) => addDraw(mode, count, copies)),
    onCall(gl, 'drawElementsInstanced', ([mode, count, , , copies]) => addDraw(mode, count, copies)),
    onCall(instanced, 'drawArraysInstancedANGLE', ([mode, , count, copies]) => addDraw(mode, count, copies)),
    onCall(instanced, 'drawElementsInstancedANGLE', ([mode, count, , , copies]) => addDraw(mode, count, copies)),
    onCall(multi, 'multiDrawArraysWEBGL', ([mode, , , counts, start, length]) => addDraws(mode, counts, start, null, 0, length)),
    onCall(multi, 'multiDrawElementsWEBGL', ([mode, counts, start, , , , length]) => addDraws(mode, counts, start, null, 0, length)),
    onCall(multi, 'multiDrawArraysInstancedWEBGL', ([mode, , , counts, start, copies, copiesStart, length]) => addDraws(mode, counts, start, copies, copiesStart, length)),
    onCall(multi, 'multiDrawElementsInstancedWEBGL', ([mode, counts, start, , , , copies, copiesStart, length]) => addDraws(mode, counts, start, copies, copiesStart, length)),
    onCall(gl, 'useProgram', ([next]) => {
      if (next && next !== program)
        getPass().programChanges++
      program = next
    }),
    onUpload(gl, bytes => getPass().sentBytes += bytes),
  ]

  return {
    stop() {
      stops.forEach(stop => stop())
      trace?.stop()
      // What is drawn outside of the engine, before the first frame has ended, still counts for one.
      const count = Math.max(1, frames)
      const listed: PassWork[] = Array.from(passes, ([name, { models, ...work }]) => ({
        name,
        drawCalls: round(work.drawCalls / count),
        triangles: Math.round(work.triangles / count),
        programChanges: round(work.programChanges / count),
        sentBytes: Math.round(work.sentBytes / count),
        models: Array.from(models.values(), model => ({ name: model.name, drawCalls: round(model.drawCalls / count), triangles: Math.round(model.triangles / count) }))
          .sort((a, b) => b.triangles - a.triangles || b.drawCalls - a.drawCalls),
      }))
      const sum = (field: keyof DrawWork): number => round(listed.reduce((total, pass) => total + pass[field], 0))
      return { frames, drawCalls: sum('drawCalls'), triangles: sum('triangles'), programChanges: sum('programChanges'), sentBytes: sum('sentBytes'), passes: listed }
    },
  }
}

function countTriangles(gl: WebGL2RenderingContext, mode: number, count: number): number {
  if (mode === gl.TRIANGLES)
    return Math.floor(count / 3)
  return mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN ? Math.max(0, count - 2) : 0
}

/** `Tree.001` and `Tree_12` are the same model: 3D tools number the copies, and loaders remove the dot. */
export function groupName(name: string): string {
  return name.replace(/(?:[\s._:#-]+\d+|\d{3,})$/, '') || name
}
