import type * as PIXI from 'pixi.js'

/** Keeps the canvas as big as it can be in something else, with the same proportions. */
export interface CanvasFit {
  /** The size of the view. The one of the application is rounded to whole pixels. */
  readonly width: number
  readonly height: number
  /** Applies the last change of size, if there is one. */
  update: () => void
  destroy: () => void
}

/**
 * Only the size of the canvas on the page and the number of its pixels change: the view keeps the
 * size given to the application, so the game does not have to know about it.
 */
export function fitCanvas(app: PIXI.Application, target: HTMLElement | Window): CanvasFit {
  const { renderer, canvas } = app
  const { width, height } = app.screen
  const { resolution } = renderer
  const { width: styleWidth, height: styleHeight } = canvas.style
  let hasResized = true

  const update = (): void => {
    if (!hasResized)
      return
    hasResized = false
    const [availableWidth, availableHeight] = 'innerWidth' in target
      ? [target.innerWidth, target.innerHeight]
      : [target.clientWidth, target.clientHeight]
    const scale = Math.min(availableWidth / width, availableHeight / height)
    // Not on the page, or hidden.
    if (!(scale > 0))
      return

    // As many pixels as the screen has there, so that nothing is blurry.
    const pixelWidth = Math.max(1, Math.round(width * scale * (window.devicePixelRatio || 1)))
    renderer.resize(width, height, pixelWidth / width)
    canvas.style.width = `${width * scale}px`
    canvas.style.height = `${height * scale}px`
  }

  // Resizing empties the canvas: wait for the next frame, which is about to draw it again.
  const onResize = (): void => {
    hasResized = true
  }
  // Also for elements: zooming in the page changes the number of pixels.
  window.addEventListener('resize', onResize)
  const observer = 'innerWidth' in target ? null : new ResizeObserver(onResize)
  if (!('innerWidth' in target))
    observer?.observe(target)
  update()

  return {
    width,
    height,
    update,
    destroy() {
      window.removeEventListener('resize', onResize)
      observer?.disconnect()
      // The application may be destroyed already.
      if (!app.renderer)
        return
      renderer.resize(width, height, resolution)
      canvas.style.width = styleWidth
      canvas.style.height = styleHeight
    },
  }
}
