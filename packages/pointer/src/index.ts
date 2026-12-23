import type { Bounds, Engine, NodeId, Plugin, Point } from '@ineka/engine'
import type { Pointer, PointerButton } from './PointerReader'
import { BUTTONS, PointerReader, WHEEL_CONTROLS } from './PointerReader'

export type { Pointer, PointerButton } from './PointerReader'

declare module '@ineka/engine' {
  interface EngineContext {
    /** Set by `@ineka/pointer`: read it with `getPointer`, `isPointerDown` and the other functions. */
    pointer?: PointerReader
  }
}

export interface PointerPluginOptions {
  /**
   * Whether a right click on the game does not open the menu of the browser. Turn it on to use the
   * right button.
   * @default false
   */
  blockContextMenu?: boolean
  /**
   * Whether the wheel does not scroll the page while the pointer is over the game.
   * @default false
   */
  preventScroll?: boolean
}

/**
 * A Plugin that reads the mouse, the fingers and the pens over the game.
 *
 * It needs a renderer such as `@ineka/pixi` or `@ineka/three`, which can be installed before or after it.
 * The buttons are also in `engine.inputs`, with `WHEEL_UP` and `WHEEL_DOWN` for each move of the wheel.
 *
 * @example
 * ```ts
 * engine.use(pointerPlugin({ blockContextMenu: true }))
 * ```
 */
export function pointerPlugin({ blockContextMenu = false, preventScroll = false }: PointerPluginOptions = {}): Plugin {
  return {
    id: 'pointer',
    install(engine) {
      const reader = new PointerReader(engine, { blockContextMenu, preventScroll })
      const controls: readonly string[] = [...BUTTONS, ...WHEEL_CONTROLS]
      const unknown = new Set<string>()

      function check(control: string): string {
        if (!controls.includes(control) && !unknown.has(control)) {
          unknown.add(control)
          console.warn(`The pointer has no control "${control}": use one of ${controls.join(', ')}`)
        }
        return control
      }

      engine.context.pointer = reader
      engine.inputs.set('pointer', {
        isDown: control => reader.isDown(check(control)),
        isPressed: control => reader.isPressed(check(control)),
        isReleased: control => reader.isReleased(check(control)),
        getValue: control => reader.isDown(check(control)) ? 1 : 0,
        getActive: () => controls.filter(control => reader.isDown(control)),
        simulate: (control, value) => reader.simulate(control === 'X' || control === 'Y' ? control : check(control), value),
      })

      return () => {
        reader.detach()
        engine.inputs.delete('pointer')
        delete engine.context.pointer
      }
    },
  }
}

// Helpers

/**
 * Gets the main pointer: the mouse, the pen or the first finger, whichever was used last.
 * Returns null when nothing is over the game, which is most of the time on a touch screen.
 *
 * @example
 * ```ts
 * const pointer = getPointer(engine)
 * if (pointer) {
 *   const { x, y } = pointer.world
 *   transform.data.rotation[turret] = Math.atan2(y - turretY, x - turretX)
 * }
 * ```
 */
export function getPointer(engine: Engine): Pointer | null {
  return engine.context.pointer?.main ?? null
}

/**
 * Gets all the pointers over the game: one for each finger on a touch screen.
 *
 * @example
 * ```ts
 * for (const pointer of getPointers(engine)) {
 *   if (isPointerPressed(engine, 'LEFT', pointer))
 *     createRipple(engine, pointer.world)
 * }
 * ```
 */
export function getPointers(engine: Engine): readonly Pointer[] {
  return engine.context.pointer?.visible ?? []
}

/**
 * Checks if a button is currently held down. A finger on the screen holds the `LEFT` button.
 *
 * @example
 * ```ts
 * if (isPointerDown(engine)) { ... }
 * if (isPointerDown(engine, 'RIGHT')) { ... }
 * ```
 *
 * @param engine The engine.
 * @param button The button, `LEFT` by default.
 * @param pointer One pointer, from {@link getPointers}. Without it, any pointer counts.
 */
export function isPointerDown(engine: Engine, button: PointerButton = 'LEFT', pointer?: Pointer): boolean {
  return engine.context.pointer?.isDown(button, pointer) ?? false
}

/**
 * Checks if a button was just pressed, or if a finger has just touched the screen.
 * A press is seen once by `fixed-step` systems and once by the other ones, at any frame rate.
 */
export function isPointerPressed(engine: Engine, button: PointerButton = 'LEFT', pointer?: Pointer): boolean {
  return engine.context.pointer?.isPressed(button, pointer) ?? false
}

/**
 * Checks if a button was just released, or if a finger was just lifted.
 */
export function isPointerReleased(engine: Engine, button: PointerButton = 'LEFT', pointer?: Pointer): boolean {
  return engine.context.pointer?.isReleased(button, pointer) ?? false
}

/**
 * Gets how far the wheel has just turned, in pixels: about 100 for a notch, positive downwards.
 * Like a press, a move is seen once by `fixed-step` systems and once by the other ones.
 *
 * @example
 * ```ts
 * zoom *= 1 - getWheel(engine) / 1000
 * ```
 */
export function getWheel(engine: Engine): number {
  return engine.context.pointer?.wheel ?? 0
}

/**
 * Checks if a pointer is over a node. It uses the rectangle around what the node draws, even when
 * something else is drawn over it.
 *
 * @example
 * ```ts
 * render.data.container[button]!.alpha = isPointerOver(engine, button) ? 1 : 0.8
 * ```
 */
export function isPointerOver(engine: Engine, nodeId: NodeId, pointer?: Pointer): boolean {
  const pointers = engine.context.pointer?.visible
  if (!pointers?.length)
    return false
  const bounds = engine.context.view?.getBounds(nodeId)
  return !!bounds && pointers.some(candidate => (!pointer || candidate === pointer) && contains(bounds, candidate.view))
}

/**
 * Checks if a node was just clicked or tapped: the left button went down on it, then up on it.
 *
 * @example
 * ```ts
 * if (isNodeClicked(engine, playButton))
 *   startGame()
 * ```
 */
export function isNodeClicked(engine: Engine, nodeId: NodeId): boolean {
  const reader = engine.context.pointer
  if (!reader?.isReleased('LEFT'))
    return false
  const bounds = engine.context.view?.getBounds(nodeId)
  return !!bounds && reader.visible.some(pointer => pointer.click
    && reader.isReleased('LEFT', pointer)
    && contains(bounds, pointer.click.from)
    && contains(bounds, pointer.click.to))
}

function contains({ x, y, width, height }: Bounds, point: Point): boolean {
  return point.x >= x && point.x < x + width && point.y >= y && point.y < y + height
}
