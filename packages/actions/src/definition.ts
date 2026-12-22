/**
 * A control of a device, as `device:control`: `keyboard:Space`, `gamepad:A`, `pointer:LEFT`.
 * The device is a name in `engine.inputs`, and the control is a name that this device knows.
 */
export type Control = `${string}:${string}`

export const DIRECTIONS = ['left', 'right', 'up', 'down'] as const

export type Direction = typeof DIRECTIONS[number]

/** The controls that push a vector in each direction. */
export type VectorBindings = { readonly [K in Direction]?: readonly Control[] }

/** The controls of an action: a list for a button, a list for each direction for a vector. */
export type ActionBindings = readonly Control[] | VectorBindings

/** Something that is pressed, such as a jump. */
export interface ButtonAction {
  readonly kind: 'button'
  /** The name of its set. */
  readonly set: string
  readonly name: string
  readonly defaults: readonly Control[]
}

/** Something with a direction, such as a move. */
export interface VectorAction {
  readonly kind: 'vector'
  /** The name of its set. */
  readonly set: string
  readonly name: string
  readonly defaults: VectorBindings
}

export type Action = ButtonAction | VectorAction

/** Actions that are used at the same time, from `defineActions`. */
export type ActionSet = Readonly<Record<string, Action>>

/**
 * Defines a set of actions, with their default controls. Define one set for each situation, such as
 * the game and its menu: the same control can be used in both.
 *
 * Like a trait, it holds no state: give it to {@link actionsPlugin} to use it in an engine.
 *
 * @example
 * ```ts
 * export const Gameplay = defineActions('gameplay', {
 *   jump: ['keyboard:Space', 'gamepad:A', 'pointer:LEFT'],
 *   move: {
 *     left: ['keyboard:KeyA', 'keyboard:ArrowLeft', 'gamepad:LEFT_X-'],
 *     right: ['keyboard:KeyD', 'keyboard:ArrowRight', 'gamepad:LEFT_X+'],
 *   },
 * })
 * ```
 *
 * @param set The name of the set, used in saved bindings.
 * @param bindings The default controls of each action.
 */
export function defineActions<T extends Record<string, ActionBindings>>(
  set: string,
  bindings: T,
): { readonly [K in keyof T]: T[K] extends readonly unknown[] ? ButtonAction : VectorAction } {
  const actions = Object.entries(bindings).map(([name, defaults]) => {
    if (Array.isArray(defaults))
      return [name, { kind: 'button', set, name, defaults }]
    const unknown = Object.keys(defaults).find(key => !DIRECTIONS.includes(key as Direction))
    if (unknown)
      throw new TypeError(`The action ${set}.${name} has no direction "${unknown}": use ${DIRECTIONS.join(', ')}`)
    return [name, { kind: 'vector', set, name, defaults }]
  })
  return Object.fromEntries(actions)
}
