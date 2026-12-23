import type { Bounds, DebugDraw, DebugLayer, Engine, EngineView, NodeId, Point } from '@ineka/engine'
import { Transform } from '@ineka/engine'
import { getNodeName } from './scene'

export interface DebugColors {
  accent: string
  onAccent: string
  green: string
  orange: string
  red: string
}

/** Where the game is on the page, in CSS pixels. */
export interface Viewport {
  x: number
  y: number
  width: number
  height: number
}

/** From a point of the world to one of the screen, in pixels. */
type Project = (x: number, y: number, height?: number) => Point

/** What the layers of the editor can draw too. */
interface EditorDraw extends DebugDraw {
  /** A rectangle in view coordinates: in perspective, it has no simple shape in the world. */
  area: (bounds: Bounds, color: string) => void
}

/** In pixels. */
const AXIS_LENGTH = 20

/** Small enough to be a good measure around a point, even in perspective. */
const STEP = 1e-3

/** How many pixels a length of 1 takes at some point of the world, in the direction where it looks the longest. */
function getScaleAt(project: Project, x: number, y: number, height: number): number {
  const origin = project(x, y, height)
  const measure = (point: Point): number => Math.hypot(point.x - origin.x, point.y - origin.y) / STEP
  return Math.max(measure(project(x + STEP, y, height)), measure(project(x, y + STEP, height)))
}

/** How many sides a circle needs, for its corners not to be seen. */
function getSideCount(radius: number): number {
  return Math.min(96, Math.max(12, Math.ceil(Math.PI / Math.acos(1 - 0.25 / Math.max(radius, 1)))))
}

export function getViewport(view: EngineView): Viewport {
  const { x, y, width, height } = view.canvas.getBoundingClientRect()
  return { x, y, width, height }
}

/** Draws over the game, on a canvas that covers exactly the one of the game. */
export class DebugCanvas {
  private readonly _context: CanvasRenderingContext2D
  private readonly _failed = new WeakSet<DebugLayer>()

  constructor(private readonly _canvas: HTMLCanvasElement, private readonly _engine: Engine, private readonly _colors: DebugColors) {
    this._context = _canvas.getContext('2d')!
  }

  public draw(layers: readonly DebugLayer[], selection: readonly NodeId[], hovered: readonly NodeId[]): void {
    const view = this._engine.context.view
    if (!view)
      return

    const viewport = getViewport(view)
    const ratio = window.devicePixelRatio
    const width = Math.round(viewport.width * ratio)
    const height = Math.round(viewport.height * ratio)
    // Resizing clears a canvas and is slow: only do it when needed.
    if (this._canvas.width !== width || this._canvas.height !== height) {
      this._canvas.width = width
      this._canvas.height = height
    }
    Object.assign(this._canvas.style, {
      left: `${viewport.x}px`,
      top: `${viewport.y}px`,
      width: `${viewport.width}px`,
      height: `${viewport.height}px`,
    })

    const context = this._context
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, width, height)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.font = '500 11px "Inter Variable", sans-serif'
    context.lineWidth = 1
    context.lineJoin = 'round'

    const scaleX = viewport.width / view.width
    const scaleY = viewport.height / view.height
    const toScreen: Project = (x, y, height) => {
      const point = view.worldToView(x, y, height)
      return { x: point.x * scaleX, y: point.y * scaleY }
    }

    const scale = { x: scaleX, y: scaleY }
    const draw = this._createDraw(toScreen, scale)
    for (const layer of layers) {
      if (this._failed.has(layer))
        continue
      try {
        layer(draw)
      }
      catch (error) {
        // It would fail again on every frame.
        this._failed.add(layer)
        console.error('A debug layer failed and is now off:', error)
      }
    }
    for (const id of hovered) {
      if (this._engine.graph.isValid(id) && !selection.includes(id))
        this._drawOutline(view, id, toScreen, scale, 1.5)
    }
    if (selection.length === 1)
      this._drawSelection(view, selection[0], toScreen, scale)
    else
      selection.forEach(id => this._drawOutline(view, id, toScreen, scale, 2))
  }

  private _createDraw(toScreen: Project, scale: Point): EditorDraw {
    const context = this._context
    const path = (points: Point[], color: string, isClosed: boolean): void => {
      context.strokeStyle = color
      context.lineWidth = 1.5
      context.beginPath()
      for (const { x, y } of points)
        context.lineTo(x, y)
      if (isClosed)
        context.closePath()
      context.stroke()
    }

    return {
      engine: this._engine,
      line: (x1, y1, x2, y2, color = this._colors.green, above = 0, endAbove = above) =>
        path([toScreen(x1, y1, above), toScreen(x2, y2, endAbove)], color, false),
      rect: (x, y, width, height, color = this._colors.green, above = 0) => {
        const [w, h] = [width / 2, height / 2]
        path([toScreen(x - w, y - h, above), toScreen(x + w, y - h, above), toScreen(x + w, y + h, above), toScreen(x - w, y + h, above)], color, true)
      },
      circle: (x, y, radius, color = this._colors.green, above = 0) => {
        // In perspective, a circle on the ground is not a circle on the screen.
        const count = getSideCount(radius * getScaleAt(toScreen, x, y, above))
        const points = Array.from({ length: count }, (_, i) => {
          const angle = i / count * Math.PI * 2
          return toScreen(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, above)
        })
        path(points, color, true)
      },
      text: (x, y, text, color = this._colors.green, above = 0) => {
        const point = toScreen(x, y, above)
        this._drawTag(point.x, point.y + 4, text, 'rgb(0 0 0 / 0.65)', color)
      },
      area: ({ x, y, width, height }, color) => {
        context.strokeStyle = color
        context.lineWidth = 1.5
        context.strokeRect(x * scale.x, y * scale.y, width * scale.x, height * scale.y)
      },
    }
  }

  /** A line of text on a background, centered under a point: it reads on any game. */
  private _drawTag(x: number, y: number, text: string, background: string, color: string): void {
    const context = this._context
    const width = context.measureText(text).width + 10
    context.fillStyle = background
    context.beginPath()
    context.roundRect(Math.round(x - width / 2), Math.round(y), width, 16, 4)
    context.fill()
    context.fillStyle = color
    context.fillText(text, Math.round(x - width / 2) + 5, Math.round(y) + 12)
  }

  private _drawOutline(view: EngineView, id: NodeId, toScreen: Project, scale: Point, lineWidth: number): Bounds | null {
    const bounds = view.getBounds(id)
    const context = this._context
    if (!bounds) {
      // It draws nothing: show where it is.
      if (this._engine.has(id, Transform)) {
        const { data } = this._engine.get(Transform)
        const { x, y } = toScreen(data.worldX[id], data.worldY[id], view.getHeight?.(id))
        context.strokeStyle = this._colors.accent
        context.lineWidth = lineWidth
        context.beginPath()
        context.arc(x, y, 6, 0, Math.PI * 2)
        context.stroke()
        context.lineWidth = 1
      }
      return null
    }
    const outline = { x: bounds.x * scale.x - 3, y: bounds.y * scale.y - 3, width: bounds.width * scale.x + 6, height: bounds.height * scale.y + 6 }
    context.strokeStyle = this._colors.accent
    context.lineWidth = lineWidth
    context.beginPath()
    context.roundRect(outline.x, outline.y, outline.width, outline.height, 3)
    context.stroke()
    context.lineWidth = 1
    return outline
  }

  private _drawSelection(view: EngineView, id: NodeId, toScreen: Project, scale: Point): void {
    const outline = this._drawOutline(view, id, toScreen, scale, 2)
    if (!this._engine.has(id, Transform))
      return

    // The axes of the node: x in red, y in green.
    const context = this._context
    const { data } = this._engine.get(Transform)
    const [x, y] = [data.worldX[id], data.worldY[id]]
    const height = view.getHeight?.(id) ?? 0
    const origin = toScreen(x, y, height)
    const rotation = data.worldRotation[id]
    const length = AXIS_LENGTH / (getScaleAt(toScreen, x, y, height) || 1)
    context.lineWidth = 2
    for (const [angle, color] of [[rotation, this._colors.red], [rotation + Math.PI / 2, this._colors.green]] as const) {
      const end = toScreen(x + Math.cos(angle) * length, y + Math.sin(angle) * length, height)
      context.strokeStyle = color
      context.beginPath()
      context.moveTo(origin.x, origin.y)
      context.lineTo(end.x, end.y)
      context.stroke()
    }
    context.lineWidth = 1

    const label = `${getNodeName(this._engine, id)}  ${Math.round(x)}, ${Math.round(y)}`
    const tagX = outline ? outline.x + outline.width / 2 : origin.x
    const top = outline ? outline.y : origin.y
    // Above the node, where it does not cover the names of the debug layer, unless there is no room.
    const tagY = top >= 24 ? top - 21 : (outline ? outline.y + outline.height + 5 : origin.y + 26)
    this._drawTag(tagX, tagY, label, this._colors.accent, this._colors.onAccent)
  }
}

/** The layers that work in any game. */
export function createLayers(colors: DebugColors): Record<string, DebugLayer> {
  const forEachNode = (engine: Engine, callback: (id: NodeId, x: number, y: number, height: number) => void): void => {
    const nodes = engine.query(Transform)
    const { worldX, worldY } = engine.get(Transform).data
    const { view } = engine.context
    for (let i = 0; i < nodes.activeNodeCount; i++) {
      const id = nodes.activeNodes[i]
      callback(id, worldX[id], worldY[id], view?.getHeight?.(id) ?? 0)
    }
  }

  return {
    Bounds: (draw) => {
      const { engine, area } = draw as EditorDraw
      forEachNode(engine, (id) => {
        const bounds = engine.context.view!.getBounds(id)
        if (bounds)
          area(bounds, colors.green)
      })
    },
    Origins: ({ engine, line }) => {
      const { worldToView } = engine.context.view!
      forEachNode(engine, (_, x, y, height) => {
        // As big on the screen, whatever the unit of the world is.
        const size = 4 / (getScaleAt(worldToView, x, y, height) || 1)
        line(x - size, y, x + size, y, colors.orange, height)
        line(x, y - size, x, y + size, colors.orange, height)
      })
    },
    Names: ({ engine, text }) => {
      forEachNode(engine, (id, x, y, height) => text(x, y, getNodeName(engine, id), '#fff', height))
    },
  }
}
