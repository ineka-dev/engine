import type { ThreeContext } from './plugin'
import * as THREE from 'three'

/** The size of the view, in the pixels of the page. */
export interface ViewSize {
  width: number
  height: number
  /** How many pixels are drawn for each one of the page, in both directions. */
  pixelRatio: number
}

/** Keeps the canvas as big as something else. */
export class CanvasFit {
  private readonly _listeners = new AbortController()
  private readonly _observer: ResizeObserver | null = null
  /** Whether the page has changed. Resizing empties the canvas: it waits for a frame, which draws it again. */
  private _hasResized = true
  private _camera: THREE.Camera | null = null
  private _maxPixelRatio = 0
  private _scale = 0

  constructor(private readonly _three: ThreeContext, private readonly _target: HTMLElement | Window) {
    const onResize = (): void => {
      this._hasResized = true
    }
    // Also for elements: zooming in the page changes the number of pixels.
    window.addEventListener('resize', onResize, { signal: this._listeners.signal })
    if (!('innerWidth' in _target)) {
      this._observer = new ResizeObserver(onResize)
      this._observer.observe(_target)
    }
  }

  public update(): void {
    const { renderer, camera, maxPixelRatio, adaptive } = this._three
    const scale = adaptive?.scale ?? 1
    const hasNewRatio = maxPixelRatio !== this._maxPixelRatio || scale !== this._scale
    if (!this._hasResized && camera === this._camera && !hasNewRatio)
      return
    const [width, height] = 'innerWidth' in this._target
      ? [this._target.innerWidth, this._target.innerHeight]
      : [this._target.clientWidth, this._target.clientHeight]
    // Not on the page, or hidden.
    if (!(width > 0 && height > 0))
      return

    // It makes the picture again by itself when the ratio is another one.
    if (this._hasResized || hasNewRatio)
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio) * scale)
    if (this._hasResized)
      renderer.setSize(width, height)
    this._hasResized = false
    this._maxPixelRatio = maxPixelRatio
    this._scale = scale
    this._camera = camera
    setAspect(camera, width / height)
  }

  public destroy(): void {
    this._listeners.abort()
    this._observer?.disconnect()
  }
}

/** Shows more or less on the sides: what is at the top and at the bottom of the view stays there. */
function setAspect(camera: THREE.Camera, aspect: number): void {
  if (camera instanceof THREE.PerspectiveCamera) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
  }
  else if (camera instanceof THREE.OrthographicCamera) {
    const center = (camera.left + camera.right) / 2
    const halfWidth = Math.abs(camera.top - camera.bottom) / 2 * aspect
    camera.left = center - halfWidth
    camera.right = center + halfWidth
    camera.updateProjectionMatrix()
  }
}
