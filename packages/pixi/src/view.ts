import type { Bounds, CameraView, Engine, EngineView, NodeId } from '@ineka/engine'
import type { CanvasFit } from './fit'
import type { Stage } from './stage'
import * as PIXI from 'pixi.js'
import { Render } from './render'

/** How the world is shown, for the other packages. */
export class PixiView implements EngineView {
  private _camera: CameraView | null = null
  private readonly _bounds = new PIXI.Bounds()

  constructor(
    private readonly _engine: Engine,
    private readonly _app: PIXI.Application,
    private readonly _stage: Stage,
    private readonly _fit: CanvasFit | null,
  ) {}

  public get canvas(): HTMLCanvasElement { return this._app.canvas }
  public get width(): number { return this._fit?.width ?? this._app.screen.width }
  public get height(): number { return this._fit?.height ?? this._app.screen.height }

  // Properties and not methods, so that they can be taken out of the view.
  public worldToView = (x: number, y: number): PIXI.Point => this._stage.world.toGlobal({ x, y })

  public viewToWorld = (x: number, y: number): PIXI.Point => this._stage.world.toLocal({ x, y })

  public setCamera = (camera: CameraView | null): void => {
    this._camera = camera && { x: camera.x, y: camera.y, zoom: camera.zoom, rotation: camera.rotation }
    this.applyCamera()
  }

  /** Called for each frame too: the center of the view moves when its size changes. */
  public applyCamera(): void {
    const { world } = this._stage
    if (!this._camera) {
      world.position.set(0, 0)
      world.pivot.set(0, 0)
      world.scale.set(1, 1)
      world.rotation = 0
      return
    }
    const { x, y, zoom, rotation } = this._camera
    // The game can also have moved or scaled the stage itself.
    const center = this._app.stage.toLocal({ x: this.width / 2, y: this.height / 2 })
    world.position.set(center.x, center.y)
    world.pivot.set(x, y)
    world.scale.set(zoom, zoom)
    world.rotation = -rotation
  }

  public getBounds = (nodeId: NodeId): Bounds | null => {
    const container = this._engine.has(nodeId, Render) ? this._engine.get(Render).data.container[nodeId] : null
    if (!container || !isShown(container))
      return null
    // The container of the plugin also holds the ones of the children: they have their own bounds.
    if (!this._stage.isOwned(container))
      return this._measure(container)

    let bounds: Bounds | null = null
    for (const object of this._stage.getObjects(nodeId))
      bounds = merge(bounds, this._measure(object))
    return bounds
  }

  private _measure(object: PIXI.Container): Bounds | null {
    const { x, y, width, height } = object.getBounds(false, this._bounds)
    return width > 0 || height > 0 ? { x, y, width, height } : null
  }
}

/** Whether it is on the stage, and not hidden by itself or by what holds it. */
function isShown(container: PIXI.Container): boolean {
  if (!container.parent)
    return false
  let current: PIXI.Container | null = container
  while (current?.visible)
    current = current.parent
  return !current
}

function merge(a: Bounds | null, b: Bounds | null): Bounds | null {
  if (!a || !b)
    return a ?? b
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)]
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  }
}
