import type { Bounds, Engine, EngineView, NodeId, Plugin } from '@ineka/engine'
import type { ShakeOptions } from './shake'
import { defineTrait, NO_NODE, nodeRef, resolveNodeRef, setWorldPosition, Transform } from '@ineka/engine'
import { Shake } from './shake'

/**
 * Global Trait Definition for a camera. What is at the position of its node is at the center of the
 * view, and the view turns with the node.
 *
 * Move the node like any other one, or give it a `target` to follow.
 *
 * @example
 * ```ts
 * createNode(engine, [Camera({
 *   target: getNodeRef(engine, player),
 *   smoothing: 0.1,
 *   bounds: { x: 0, y: 0, width: 3000, height: 600 },
 * })])
 * ```
 */
export const Camera = defineTrait({
  /** Whether it can be used. Among several active cameras, the last one added is used. */
  active: true,
  /** `2` shows everything twice as big. */
  zoom: 1,
  /** The node to follow. Without one, or once it is destroyed, the camera stays where it is. */
  target: nodeRef(),
  /** How many seconds it takes to go half the way to the target. 0 to never be late. */
  smoothing: 0,
  /** How far from the target the camera looks, for example to show more of what is above it. */
  offsetX: 0,
  offsetY: 0,
  /** The size of the area around the center, in the world, where the target moves without the camera. */
  deadZoneWidth: 0,
  deadZoneHeight: 0,
  /**
   * The part of the world that the view does not leave. When it is smaller than the view, it is centered.
   * In 3D, it is where the point that the camera looks at has to stay.
   */
  bounds: null as Bounds | null,
}, {
  name: 'Camera',
  plugin: 'camera',
  // Both: the Transform given to `createNode` is used first, and one is only added without it.
  requires: [Transform],
  autoAdd: [Transform],
  editor: { fields: { zoom: { min: 0.01, step: 0.01 }, smoothing: { min: 0, step: 0.01 }, deadZoneWidth: { min: 0 }, deadZoneHeight: { min: 0 } } },
})

interface CameraState {
  readonly shake: Shake
  /** When each camera was added, to know which one is the last. */
  readonly ages: Map<NodeId, number>
  /** The camera of the last frame. Another one starts on its target, wherever it was left. */
  current: NodeId
}

const states = new WeakMap<Engine, CameraState>()

/**
 * A Plugin that shows the world through the active {@link Camera}.
 * It needs a renderer that sets `engine.context.view`, such as `@ineka/pixi` or `@ineka/three`, installed before or after it.
 *
 * Without an active camera, the world position (0, 0) is at the top left of the view.
 *
 * @example
 * ```ts
 * engine.use(pixiPlugin({ app }))
 * engine.use(cameraPlugin())
 * ```
 */
export function cameraPlugin(): Plugin {
  return {
    id: 'camera',
    install(engine) {
      const state: CameraState = { shake: new Shake(), ages: new Map(), current: NO_NODE }
      states.set(engine, state)

      const camera = engine.get(Camera)
      let nextAge = 0
      for (let i = 0; i < camera.activeNodeCount; i++)
        state.ages.set(camera.activeNodes[i], nextAge++)
      camera.onAdd(nodeId => state.ages.set(nodeId, nextAge++))
      camera.onRemove((nodeId) => {
        state.ages.delete(nodeId)
        // Its ID can be given to another one.
        if (state.current === nodeId)
          state.current = NO_NODE
      })

      /** The view that shows what a camera sees, to only reset what was set here. */
      let shownIn: EngineView | null = null
      const reset = (): void => {
        // The renderer may be gone, or replaced.
        if (shownIn && shownIn === engine.context.view)
          shownIn.setCamera(null)
        shownIn = null
      }

      // While rendering, transforms hold the smoothed positions: the target does not shake.
      engine.addSystem('render', (_, delta) => {
        const { view } = engine.context
        const { shake } = state
        shake.update(delta)
        const nodeId = getActiveCamera(engine)
        if (!view || nodeId === NO_NODE) {
          state.current = NO_NODE
          reset()
          return
        }

        moveCamera(engine, view, nodeId, state.current === nodeId ? delta : Number.POSITIVE_INFINITY)
        state.current = nodeId
        const { data } = engine.get(Transform)
        const zoom = getZoom(engine, nodeId)
        view.setCamera({
          x: data.worldX[nodeId] + shake.x / zoom,
          y: data.worldY[nodeId] + shake.y / zoom,
          zoom,
          rotation: data.worldRotation[nodeId] + shake.rotation,
        })
        shownIn = view
      }, { name: 'camera', before: ['pixi', 'three'] })

      engine.debugLayers.set('Camera', (draw) => {
        const nodeId = getActiveCamera(engine)
        if (nodeId === NO_NODE)
          return
        const { bounds, deadZoneWidth, deadZoneHeight } = camera.data
        const area = bounds[nodeId]
        if (area)
          draw.rect(area.x + area.width / 2, area.y + area.height / 2, area.width, area.height)
        const { view } = engine.context
        if (view && (deadZoneWidth[nodeId] > 0 || deadZoneHeight[nodeId] > 0)) {
          const center = view.viewToWorld(view.width / 2, view.height / 2)
          draw.rect(center.x, center.y, deadZoneWidth[nodeId], deadZoneHeight[nodeId])
        }
      })

      return () => {
        reset()
        engine.debugLayers.delete('Camera')
        states.delete(engine)
      }
    },
  }
}

/**
 * Gets the camera that is used: the last one added among the active ones, or `NO_NODE` (-1).
 */
export function getActiveCamera(engine: Engine): NodeId {
  const ages = states.get(engine)?.ages
  if (!ages)
    return NO_NODE
  const { data, activeNodes, activeNodeCount } = engine.get(Camera)
  let last = NO_NODE
  for (let i = 0; i < activeNodeCount; i++) {
    const nodeId = activeNodes[i]
    if (data.active[nodeId] && engine.has(nodeId, Transform) && (last === NO_NODE || ages.get(nodeId)! > ages.get(last)!))
      last = nodeId
  }
  return last
}

/**
 * Uses a camera instead of all the other ones, by changing their `active` fields.
 *
 * @example
 * ```ts
 * activateCamera(engine, bossCamera)
 * ```
 */
export function activateCamera(engine: Engine, nodeId: NodeId): void {
  const { data, activeNodes, activeNodeCount } = engine.get(Camera)
  for (let i = 0; i < activeNodeCount; i++)
    data.active[activeNodes[i]] = activeNodes[i] === nodeId ? 1 : 0
}

/**
 * Puts the active camera on its target at once, without smoothing. Call it after a teleport.
 * A camera also starts on its target each time it becomes the one that is used.
 *
 * @example
 * ```ts
 * setWorldPosition(engine, player, checkpoint.x, checkpoint.y)
 * engine.snap(player)
 * snapCamera(engine)
 * ```
 */
export function snapCamera(engine: Engine): void {
  const state = states.get(engine)
  if (state)
    state.current = NO_NODE
}

/**
 * Shakes the view for a moment, for an explosion or a hit. It fades out by itself.
 * Only the view moves: the position of the camera does not change. It can show a little of what is
 * out of its bounds.
 *
 * @example
 * ```ts
 * shakeCamera(engine, { strength: 20, duration: 0.5 })
 * ```
 */
export function shakeCamera(engine: Engine, options: ShakeOptions = {}): void {
  states.get(engine)?.shake.start(options)
}

/**
 * Gets the part of the world that is in the view, with a camera or not. For example to create
 * enemies just out of sight, or to skip what is far away. It is null without a renderer.
 *
 * With a rotated camera, it is the smallest upright rectangle around what is in the view.
 */
export function getVisibleArea(engine: Engine): Bounds | null {
  const { view } = engine.context
  if (!view)
    return null
  const corners = [view.viewToWorld(0, 0), view.viewToWorld(view.width, 0), view.viewToWorld(0, view.height), view.viewToWorld(view.width, view.height)]
  const xs = corners.map(({ x }) => x)
  const ys = corners.map(({ y }) => y)
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

function getZoom(engine: Engine, nodeId: NodeId): number {
  // Zero would divide by it, and less would show the world upside down.
  return Math.max(engine.get(Camera).data.zoom[nodeId], 0.001)
}

/**
 * Moves the node of a camera to follow its target and to stay in its bounds.
 *
 * What a render system writes in Transform is kept after the frame, so the camera goes on from there
 * on the next one. It only writes when it has to, to not disturb a camera that the game moves itself.
 *
 * With an infinite `delta`, it is on its target at once.
 */
function moveCamera(engine: Engine, view: EngineView, nodeId: NodeId, delta: number): void {
  const { data } = engine.get(Transform)
  const { data: camera } = engine.get(Camera)
  const [startX, startY] = [data.worldX[nodeId], data.worldY[nodeId]]
  let [x, y] = [startX, startY]

  const target = resolveNodeRef(engine, camera.target[nodeId])
  if (target !== NO_NODE && target !== nodeId && engine.has(target, Transform)) {
    const goalX = data.worldX[target] + camera.offsetX[nodeId]
    const goalY = data.worldY[target] + camera.offsetY[nodeId]
    const isImmediate = delta === Number.POSITIVE_INFINITY
    const smoothing = camera.smoothing[nodeId]
    // The same part of the way in the same time, in one long frame or in several short ones.
    const part = isImmediate || !(smoothing > 0) ? 1 : 1 - 2 ** (-delta / smoothing)
    x += getExcess(goalX - x, isImmediate ? 0 : camera.deadZoneWidth[nodeId]) * part
    y += getExcess(goalY - y, isImmediate ? 0 : camera.deadZoneHeight[nodeId]) * part
  }

  const bounds = camera.bounds[nodeId]
  if (bounds) {
    const zoom = getZoom(engine, nodeId)
    const cos = Math.abs(Math.cos(data.worldRotation[nodeId]))
    const sin = Math.abs(Math.sin(data.worldRotation[nodeId]))
    const { width, height } = view.visibleSize ?? view
    x = clampAxis(x, bounds.x, bounds.width, (width * cos + height * sin) / zoom)
    y = clampAxis(y, bounds.y, bounds.height, (width * sin + height * cos) / zoom)
  }

  if (x === startX && y === startY)
    return
  setWorldPosition(engine, nodeId, x, y)
  // World positions were computed before this system. The children of the camera move with it.
  if (engine.graph.firstChild[nodeId] !== NO_NODE) {
    engine.updateWorldTransforms()
    return
  }
  data.worldX[nodeId] = x
  data.worldY[nodeId] = y
}

/** How much of a distance is out of a zone of a given size, centered on 0. */
function getExcess(distance: number, size: number): number {
  return Math.sign(distance) * Math.max(0, Math.abs(distance) - size / 2)
}

/** Keeps a view of a given size between two edges, or in the middle when it does not fit. */
function clampAxis(center: number, start: number, size: number, viewSize: number): number {
  if (viewSize >= size)
    return start + size / 2
  return Math.min(Math.max(center, start + viewSize / 2), start + size - viewSize / 2)
}
