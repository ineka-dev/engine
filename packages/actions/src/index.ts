import type { Engine, Plugin, Point } from '@ineka/engine'
import type { SavedBindings, WaitForControlOptions } from './ActionsReader'
import type { Action, ActionBindings, ActionSet, ButtonAction, Control, Direction, VectorAction } from './definition'
import { EngineError } from '@ineka/engine'
import { ActionsReader } from './ActionsReader'

export type { ActionInfo, SavedBindings, WaitForControlOptions } from './ActionsReader'
export { defineActions } from './definition'
export type { Action, ActionBindings, ActionSet, ButtonAction, Control, Direction, VectorAction, VectorBindings } from './definition'

declare module '@ineka/engine' {
  interface EngineContext {
    /** Set by `@ineka/actions`: read it with `isActionDown`, `getActionVector` and the other functions. */
    actions?: ActionsReader
  }
}

/**
 * A Plugin that turns the controls of any device into the actions of the game.
 *
 * It reads the devices of `engine.inputs`, so it works with the ones that are installed, in any order.
 *
 * @example
 * ```ts
 * engine.use(keyboardPlugin())
 * engine.use(gamepadPlugin())
 * engine.use(actionsPlugin([Gameplay, Menu]))
 * ```
 *
 * @param sets The sets made with {@link defineActions}.
 */
export function actionsPlugin(sets: readonly ActionSet[]): Plugin {
  return {
    id: 'actions',
    install(engine) {
      const actions = new ActionsReader(engine, sets)
      engine.context.actions = actions
      return () => {
        actions.stopWaiting()
        delete engine.context.actions
      }
    },
  }
}

function getReader(engine: Engine): ActionsReader {
  if (!engine.context.actions)
    throw new EngineError(engine, 'ENGINE:FAILURE', 'There are no actions: install actionsPlugin first')
  return engine.context.actions
}

// Reading

/**
 * Checks if an action is currently held down, by any of its controls.
 *
 * @example
 * ```ts
 * if (isActionDown(engine, Gameplay.run)) { ... }
 * ```
 */
export function isActionDown(engine: Engine, action: Action): boolean {
  return engine.context.actions?.isDown(action) ?? false
}

/**
 * Checks if an action was just pressed. A second control does not press it again while the first one is held.
 * A press is seen once by `fixed-step` systems and once by the other ones, at any frame rate.
 *
 * @example
 * ```ts
 * if (isActionPressed(engine, Gameplay.jump)) { ... }
 * ```
 */
export function isActionPressed(engine: Engine, action: Action): boolean {
  return engine.context.actions?.isPressed(action) ?? false
}

/**
 * Checks if an action was just released: none of its controls is held any more.
 */
export function isActionReleased(engine: Engine, action: Action): boolean {
  return engine.context.actions?.isReleased(action) ?? false
}

/**
 * Gets how far an action is pressed, from 0 to 1: a trigger gives every value in between.
 *
 * @example
 * ```ts
 * const throttle = getActionValue(engine, Driving.accelerate)
 * ```
 */
export function getActionValue(engine: Engine, action: ButtonAction): number {
  return engine.context.actions?.getValue(action) ?? 0
}

/**
 * Gets the direction of an action, with a length from 0 to 1. Right and down are positive.
 * A diagonal is not faster than a straight line, with keys or with a stick.
 *
 * @example
 * ```ts
 * const { x, y } = getActionVector(engine, Gameplay.move)
 * velocity.data.x[player] = x * SPEED
 * velocity.data.y[player] = y * SPEED
 * ```
 */
export function getActionVector(engine: Engine, action: VectorAction): Point {
  return engine.context.actions?.getVector(action) ?? { x: 0, y: 0 }
}

/**
 * Turns a set of actions on or off, from the next frame. Actions that are held are released.
 * A button that is already held when its set is turned on has to be pressed again, so that the key
 * that closes a menu does not also make the player jump.
 *
 * @example
 * ```ts
 * setActionsEnabled(engine, Gameplay, false)
 * setActionsEnabled(engine, Menu, true)
 * ```
 */
export function setActionsEnabled(engine: Engine, set: ActionSet, isEnabled: boolean): void {
  getReader(engine).setEnabled(set, isEnabled)
}

// Rebinding

/**
 * Waits for the next control that the player uses, on any device. What is already held does not count.
 * No action works until then. Gives null when the player cancels, with Escape by default.
 *
 * @example
 * ```ts
 * const control = await waitForControl(engine)
 * if (control)
 *   replaceBinding(engine, Gameplay.jump, 'keyboard:Space', control)
 * ```
 */
export function waitForControl(engine: Engine, options?: WaitForControlOptions): Promise<Control | null> {
  return getReader(engine).waitForControl(options)
}

/** Gets the controls of an action: a list for a button, a list for each direction for a vector. */
export function getBindings(engine: Engine, action: ButtonAction): Control[]
export function getBindings(engine: Engine, action: VectorAction): Record<Direction, Control[]>
export function getBindings(engine: Engine, action: Action): ActionBindings
export function getBindings(engine: Engine, action: Action): ActionBindings {
  return getReader(engine).getBindings(action)
}

/**
 * Sets all the controls of an action.
 *
 * @example
 * ```ts
 * setBindings(engine, Gameplay.jump, ['keyboard:KeyJ', 'gamepad:A'])
 * ```
 */
export function setBindings<A extends Action>(engine: Engine, action: A, bindings: A['defaults']): void {
  getReader(engine).setBindings(action, bindings)
}

/**
 * Replaces one control of an action, and leaves the other ones. For a vector, the new control takes
 * the direction of the previous one.
 *
 * @example
 * ```ts
 * replaceBinding(engine, Gameplay.move, 'keyboard:KeyA', 'keyboard:KeyQ')
 * ```
 */
export function replaceBinding(engine: Engine, action: Action, from: Control, to: Control): void {
  getReader(engine).replaceBinding(action, from, to)
}

/**
 * Finds the actions of a set that already use a control. Call it before `replaceBinding`.
 *
 * @example
 * ```ts
 * const [other] = findConflicts(engine, Gameplay, control)
 * if (other)
 *   console.log(`Already used by ${other.name}`)
 * ```
 */
export function findConflicts(engine: Engine, set: ActionSet, control: Control): Action[] {
  return getReader(engine).findConflicts(set, control)
}

/**
 * Puts the default controls back: of an action, of a set, or of everything.
 *
 * @example
 * ```ts
 * resetBindings(engine, Gameplay.jump)
 * resetBindings(engine)
 * ```
 */
export function resetBindings(engine: Engine, target?: Action | ActionSet): void {
  getReader(engine).resetBindings(target)
}

/**
 * Gets the bindings that the player has changed, as plain JSON. The other ones are left out,
 * so that they follow the defaults of the next versions of the game.
 *
 * @example
 * ```ts
 * localStorage.setItem('bindings', JSON.stringify(saveBindings(engine)))
 * ```
 */
export function saveBindings(engine: Engine): SavedBindings {
  return getReader(engine).save()
}

/**
 * Restores the bindings given by `saveBindings`. Actions that are not there, or that are not valid,
 * get their defaults.
 *
 * @example
 * ```ts
 * loadBindings(engine, JSON.parse(localStorage.getItem('bindings') ?? 'null'))
 * ```
 */
export function loadBindings(engine: Engine, saved: SavedBindings | null | undefined): void {
  getReader(engine).load(saved)
}
