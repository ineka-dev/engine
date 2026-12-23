import type { Engine } from '../core/Engine'
import type { NodeId } from './node'

export interface Point {
  x: number
  y: number
}

export interface Bounds extends Point {
  width: number
  height: number
}

/** What is shown of the world. */
export interface CameraView {
  /** The world position at the center of the view. */
  x: number
  y: number
  /** `2` shows everything twice as big. */
  zoom: number
  /** In radians. */
  rotation: number
}

/**
 * How the world is shown on screen. A renderer plugin sets it as `engine.context.view`,
 * so that tools can draw over the game and find what is under the pointer.
 *
 * View coordinates go from (0, 0) to (width, height), whatever the size of the canvas on the page.
 */
export interface EngineView {
  readonly canvas: HTMLCanvasElement
  readonly width: number
  readonly height: number
  /**
   * How much of the world is in view with a zoom of 1, for what must not show more than a part of it.
   * It is the size of the view when it is not there.
   */
  readonly visibleSize?: { readonly width: number, readonly height: number }
  /** In 3D, `height` is how far above the ground the point is. */
  worldToView: (x: number, y: number, height?: number) => Point
  /** In 3D, it gives the point that is seen there at some `height` above the ground. */
  viewToWorld: (x: number, y: number, height?: number) => Point
  /** What a node covers in view coordinates, or null when it draws nothing. */
  getBounds: (nodeId: NodeId) => Bounds | null
  /**
   * The node that is seen at a point, or `NO_NODE`. Only for a renderer that can tell from what is
   * drawn: tools use the bounds otherwise.
   */
  pick?: (x: number, y: number) => NodeId
  /**
   * Shows the world as seen by a camera, or without one when it is null: the world position (0, 0)
   * is then at the top left of the view.
   */
  setCamera: (camera: CameraView | null) => void
}

/** Draws in world coordinates, over the game. Line widths and text keep their size on screen. */
export interface DebugDraw {
  readonly engine: Engine
  line: (x1: number, y1: number, x2: number, y2: number, color?: string) => void
  /** A rectangle given by its center. */
  rect: (x: number, y: number, width: number, height: number, color?: string) => void
  circle: (x: number, y: number, radius: number, color?: string) => void
  text: (x: number, y: number, text: string, color?: string) => void
}

/** Something to draw over the game to understand it, called for each frame while it is shown. */
export type DebugLayer = (draw: DebugDraw) => void
