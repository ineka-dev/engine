import type { Engine } from '@ineka/engine'

type GL = WebGL2RenderingContext

/** The context that the renderer has made, or null when it draws in another way. */
export function getGl(engine: Engine): GL | null {
  const canvas = engine.context.view?.canvas
  const gl = canvas?.getContext?.('webgl2') ?? canvas?.getContext?.('webgl')
  return typeof (gl as Partial<GL> | null | undefined)?.drawElements === 'function' ? gl as GL : null
}

/** Calls a function before a method of an object, until the returned one is called. */
export function onCall(owner: any, method: string, callback: (args: any[]) => void): () => void {
  const original = owner?.[method]
  if (typeof original !== 'function')
    return () => {}
  const own = Object.getOwnPropertyDescriptor(owner, method)
  let isOn = true
  const wrapped = function (this: unknown, ...args: unknown[]): unknown {
    if (isOn)
      callback(args)
    return original.apply(this, args)
  }
  owner[method] = wrapped
  return () => {
    isOn = false
    // Another tool can have wrapped it since: it would be lost.
    if (owner[method] !== wrapped)
      return
    if (own)
      Object.defineProperty(owner, method, own)
    else
      delete owner[method]
  }
}

/** Calls a function with the size of what is sent to the graphics card, in bytes: the vertices, the copies and the pictures. */
export function onUpload(gl: GL, callback: (bytes: number) => void): () => void {
  const listen = (method: string, getSize: (args: any[]) => number): (() => void) => onCall(gl, method, (args) => {
    const bytes = getSize(args)
    if (bytes > 0)
      callback(bytes)
  })
  // The last argument that holds something: a source in memory, or an element of the page.
  const getSource = (args: any[]): any => args.findLast(arg => typeof arg === 'object' && arg !== null)
  const stops = [
    // A number only makes room.
    listen('bufferData', ([, data, , offset, length]) => getDataSize(data, offset, length)),
    listen('bufferSubData', ([, , data, offset, length]) => getDataSize(data, offset, length)),
    ...['compressedTexImage2D', 'compressedTexSubImage2D', 'compressedTexImage3D', 'compressedTexSubImage3D'].map(method =>
      listen(method, args => getDataSize(getSource(args)))),
    // With its size, or with the one of an element of the page.
    listen('texImage2D', args => args.length > 6 ? getPictureSize(gl, getSource(args), args[3] * args[4], args[6], args[7]) : getPictureSize(gl, args[5], null, args[3], args[4])),
    listen('texSubImage2D', args => args.length > 7 ? getPictureSize(gl, getSource(args), args[4] * args[5], args[6], args[7]) : getPictureSize(gl, args[6], null, args[4], args[5])),
    listen('texImage3D', args => getPictureSize(gl, getSource(args), args[3] * args[4] * args[5], args[7], args[8])),
    listen('texSubImage3D', args => getPictureSize(gl, getSource(args), args[5] * args[6] * args[7], args[8], args[9])),
  ]
  return () => stops.forEach(stop => stop())
}

/** `offset` and `length` count elements of the array, and a length of 0 is all that is left. */
function getDataSize(data: any, offset: number = 0, length: number = 0): number {
  if (typeof data?.byteLength !== 'number')
    return 0
  const size = data.BYTES_PER_ELEMENT ?? 1
  return length > 0 ? length * size : data.byteLength - offset * size
}

function getPictureSize(gl: GL, source: any, pixels: number | null, format: number, type: number): number {
  if (!source)
    return 0
  const count = pixels ?? (source.naturalWidth ?? source.videoWidth ?? source.displayWidth ?? source.width) * (source.naturalHeight ?? source.videoHeight ?? source.displayHeight ?? source.height)
  const size = count * getPixelSize(gl, format, type)
  // An array can be larger than the part that is taken from it.
  return typeof source.byteLength === 'number' ? Math.min(size, source.byteLength) : size
}

/** In bytes. */
function getPixelSize(gl: GL, format: number, type: number): number {
  switch (type) {
    case gl.UNSIGNED_SHORT_5_6_5:
    case gl.UNSIGNED_SHORT_4_4_4_4:
    case gl.UNSIGNED_SHORT_5_5_5_1:
      return 2
    case gl.UNSIGNED_INT_2_10_10_10_REV:
    case gl.UNSIGNED_INT_10F_11F_11F_REV:
    case gl.UNSIGNED_INT_5_9_9_9_REV:
    case gl.UNSIGNED_INT_24_8:
      return 4
  }
  const channels = format === gl.RGBA || format === gl.RGBA_INTEGER
    ? 4
    : format === gl.RGB || format === gl.RGB_INTEGER
      ? 3
      : format === gl.RG || format === gl.RG_INTEGER || format === gl.LUMINANCE_ALPHA ? 2 : 1
  const isWide = type === gl.FLOAT || type === gl.INT || type === gl.UNSIGNED_INT
  const isHalf = type === gl.HALF_FLOAT || type === gl.SHORT || type === gl.UNSIGNED_SHORT
  return channels * (isWide ? 4 : isHalf ? 2 : 1)
}
