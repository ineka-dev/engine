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
    const toScreen = (x: number, y: number): Point => {
      const point = view.worldToView(x, y)
      return { x: point.x * scaleX, y: point.y * scaleY }
    }

    const draw = this._createDraw(toScreen)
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
    const scale = { x: scaleX, y: scaleY }
    for (const id of hovered) {
      if (this._engine.graph.isValid(id) && !selection.includes(id))
        this._drawOutline(view, id, toScreen, scale, 1.5)
    }
    if (selection.length === 1)
      this._drawSelection(view, selection[0], toScreen, scale)
    else
      selection.forEach(id => this._drawOutline(view, id, toScreen, scale, 2))
  }

  private _createDraw(toScreen: (x: number, y: number) => Point): DebugDraw {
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
      line: (x1, y1, x2, y2, color = this._colors.green) =>
        path([toScreen(x1, y1), toScreen(x2, y2)], color, false),
      rect: (x, y, width, height, color = this._colors.green) => {
        const [w, h] = [width / 2, height / 2]
        path([toScreen(x - w, y - h), toScreen(x + w, y - h), toScreen(x + w, y + h), toScreen(x - w, y + h)], color, true)
      },
      circle: (x, y, radius, color = this._colors.green) => {
        const center = toScreen(x, y)
        const edge = toScreen(x + radius, y)
        context.strokeStyle = color
        context.beginPath()
        context.arc(center.x, center.y, Math.hypot(edge.x - center.x, edge.y - center.y), 0, Math.PI * 2)
        context.stroke()
      },
      text: (x, y, text, color = this._colors.green) => {
        const point = toScreen(x, y)
        this._drawTag(point.x, point.y + 4, text, 'rgb(0 0 0 / 0.65)', color)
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

  private _drawOutline(view: EngineView, id: NodeId, toScreen: (x: number, y: number) => Point, scale: Point, lineWidth: number): Bounds | null {
    const bounds = view.getBounds(id)
    const context = this._context
    if (!bounds) {
      // It draws nothing: show where it is.
      if (this._engine.has(id, Transform)) {
        const { data } = this._engine.get(Transform)
        const { x, y } = toScreen(data.worldX[id], data.worldY[id])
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

  private _drawSelection(view: EngineView, id: NodeId, toScreen: (x: number, y: number) => Point, scale: Point): void {
    const outline = this._drawOutline(view, id, toScreen, scale, 2)
    if (!this._engine.has(id, Transform))
      return

    // The axes of the node: x in red, y in green.
    const context = this._context
    const { data } = this._engine.get(Transform)
    const [x, y] = [data.worldX[id], data.worldY[id]]
    const origin = toScreen(x, y)
    const rotation = data.worldRotation[id]
    context.lineWidth = 2
    for (const [angle, color] of [[rotation, this._colors.red], [rotation + Math.PI / 2, this._colors.green]] as const) {
      context.strokeStyle = color
      context.beginPath()
      context.moveTo(origin.x, origin.y)
      context.lineTo(origin.x + Math.cos(angle) * 20, origin.y + Math.sin(angle) * 20)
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

/** The layers that work in any game, and the ones that the plugins have added. */
export function createLayers(engine: Engine, colors: DebugColors): Record<string, DebugLayer> {
  const forEachNode = (engine: Engine, callback: (id: NodeId, x: number, y: number) => void): void => {
    const nodes = engine.query(Transform)
    const { worldX, worldY } = engine.get(Transform).data
    for (let i = 0; i < nodes.activeNodeCount; i++) {
      const id = nodes.activeNodes[i]
      callback(id, worldX[id], worldY[id])
    }
  }

  return {
    // Those of the plugins, which know what their data means.
    ...Object.fromEntries(engine.debugLayers),
    Bounds: ({ engine, line }) => {
      const view = engine.context.view!
      forEachNode(engine, (id) => {
        const bounds = view.getBounds(id)
        if (!bounds)
          return
        const start = view.viewToWorld(bounds.x, bounds.y)
        const end = view.viewToWorld(bounds.x + bounds.width, bounds.y + bounds.height)
        line(start.x, start.y, end.x, start.y, colors.green)
        line(end.x, start.y, end.x, end.y, colors.green)
        line(end.x, end.y, start.x, end.y, colors.green)
        line(start.x, end.y, start.x, start.y, colors.green)
      })
    },
    Origins: ({ engine, line }) => {
      forEachNode(engine, (_, x, y) => {
        line(x - 4, y, x + 4, y, colors.orange)
        line(x, y - 4, x, y + 4, colors.orange)
      })
    },
    Names: ({ engine, text }) => {
      forEachNode(engine, (id, x, y) => text(x, y, getNodeName(engine, id), '#fff'))
    },
  }
}
