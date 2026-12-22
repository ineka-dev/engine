import type { ChatImage } from '@ineka/agent/protocol'
import type { Engine } from '@ineka/engine'

/** Agents do not see more detail than this, in pixels. */
const MAX_SIZE = 1024
/** A game that is not running, or in a hidden tab, draws nothing. */
const TIMEOUT = 1000

/** A picture of the game, taken right after it is drawn: the canvas may be empty at any other time. Null when it draws nothing. */
export function captureScreen(engine: Engine): Promise<ChatImage | null> {
  return new Promise((resolve) => {
    const { view } = engine.context
    const controller = new AbortController()
    const finish = (image: ChatImage | null): void => {
      controller.abort()
      resolve(image)
    }
    const timer = setTimeout(finish, TIMEOUT, null)
    const off = engine.on('afterStep', () => {
      try {
        finish(view ? copyCanvas(view.canvas) : null)
      }
      catch {
        // A picture from another site makes the canvas unreadable.
        finish(null)
      }
    })
    controller.signal.addEventListener('abort', () => {
      clearTimeout(timer)
      off()
    })
  })
}

function copyCanvas(source: HTMLCanvasElement): ChatImage | null {
  const scale = Math.min(1, MAX_SIZE / Math.max(source.width, source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(source.width * scale)
  canvas.height = Math.round(source.height * scale)
  const context = canvas.getContext('2d')
  if (!context || canvas.width === 0 || canvas.height === 0)
    return null
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  const mimeType = 'image/png'
  return { mimeType, data: canvas.toDataURL(mimeType).split(',')[1] }
}
