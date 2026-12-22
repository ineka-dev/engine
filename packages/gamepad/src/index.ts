import type { Engine, Plugin } from '@ineka/engine'
import { InputState } from '@ineka/engine'

declare module '@ineka/engine' {
  interface EngineContext {
    /** Set by `@ineka/gamepad`: read it with `isPadDown`, `getAxis` and the other functions. */
    gamepad?: GamepadReader
  }

  interface EngineEvents {
    /** A gamepad is ready. Browsers only show one once the player has pressed a button on it. */
    gamepadConnected: PadInfo
    /** A gamepad was unplugged, or its battery is empty. */
    gamepadDisconnected: PadInfo
  }
}

/** The buttons, by the name they have on an Xbox controller. `A` is the bottom one on every gamepad. */
export const BUTTONS = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  SELECT: 8,
  START: 9,
  L3: 10,
  R3: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
  /** The button with the logo. The system often keeps it for itself. */
  HOME: 16,
} as const

export type ButtonName = keyof typeof BUTTONS

export const AXES = {
  LEFT_X: 0,
  LEFT_Y: 1,
  RIGHT_X: 2,
  RIGHT_Y: 3,
} as const

export type AxisName = keyof typeof AXES

/** A direction of a stick, read as a button: `LEFT_X-` is the left stick pushed to the left, `LEFT_Y-` pushed up. */
export type StickDirection = `${AxisName}${'-' | '+'}`

export type TriggerName = 'LT' | 'RT'

/** A connected gamepad. */
export interface PadInfo {
  /** Which gamepad it is, to give to the other functions. It stays the same until it is unplugged. */
  readonly index: number
  /** The name of the model, as the browser gives it. */
  readonly id: string
}

export interface GamepadPluginOptions {
  /**
   * How far a stick has to be pushed before it counts, from 0 to 1. Sticks rarely rest exactly at 0.
   * The values start again from 0 at this distance, so that slow moves stay possible.
   * @default 0.15
   */
  deadzone?: number
}

export interface VibrationOptions {
  /** In milliseconds. */
  duration?: number
  /** The strength of the heavy motor, from 0 to 1. */
  strong?: number
  /** The strength of the light motor, from 0 to 1. */
  weak?: number
  /** The index of a gamepad. Defaults to the first one that is connected. */
  pad?: number
}

const AXIS_NAMES = Object.keys(AXES) as AxisName[]
const DIRECTIONS = AXIS_NAMES.flatMap(axis => [`${axis}-`, `${axis}+`] as const)
/** Everything that can be pressed. The position in the list identifies it. */
const CONTROLS: readonly string[] = [...Object.keys(BUTTONS), ...DIRECTIONS]
const BUTTON_COUNT = CONTROLS.length - DIRECTIONS.length

/** Where the first connected gamepad is kept, before the ones chosen by index. */
const DEFAULT_SLOT = 0

/** Two limits, so that a stick held halfway does not flicker. */
const DIRECTION_PRESSED = 0.5
const DIRECTION_RELEASED = 0.4

interface Slot {
  /** The gamepad seen on the last frame, or null when there is none. */
  info: PadInfo | null
  axes: number[]
  buttons: number[]
}

/** The state of the gamepads in one engine. */
class GamepadReader {
  private readonly _state: InputState<number>
  private readonly _slots: Slot[] = []
  /** A gamepad that only exists here, moved by tests and tools. It comes before the real ones. */
  private _simulated: { axes: number[], buttons: number[] } | null = null

  constructor(private readonly _engine: Engine, private readonly _deadzone: number) {
    this._state = new InputState<number>(_engine, { name: 'gamepad', poll: () => this._poll() })
  }

  public get pads(): PadInfo[] {
    return this._slots.slice(DEFAULT_SLOT + 1).flatMap(({ info }) => info ?? [])
  }

  public isDown(control: string, pad?: number): boolean {
    return this._state.isDown(getKey(control, pad))
  }

  public isPressed(control: string, pad?: number): boolean {
    return this._state.isPressed(getKey(control, pad))
  }

  public isReleased(control: string, pad?: number): boolean {
    return this._state.isReleased(getKey(control, pad))
  }

  public getAxis(axis: AxisName, pad?: number): number {
    return this._slots[getSlot(pad)]?.axes[AXES[axis]] ?? 0
  }

  public getButton(button: ButtonName, pad?: number): number {
    return this._slots[getSlot(pad)]?.buttons[BUTTONS[button]] ?? 0
  }

  public simulate(control: string, value: number): void {
    const { axes, buttons } = this._simulated ??= { axes: [0, 0, 0, 0], buttons: [] }
    if (control in BUTTONS)
      buttons[BUTTONS[control as ButtonName]] = value
    else if (control in AXES)
      axes[AXES[control as AxisName]] = value
    else
      axes[AXES[control.slice(0, -1) as AxisName]] = control.endsWith('-') ? -value : value
  }

  private _read(): readonly (Gamepad | null)[] {
    if (!this._simulated)
      return readGamepads()
    const { axes, buttons } = this._simulated
    const pad = {
      index: 0,
      id: 'Simulated gamepad',
      connected: true,
      axes,
      buttons: Array.from({ length: BUTTON_COUNT }, (_, i) => ({ value: buttons[i] ?? 0, pressed: (buttons[i] ?? 0) > 0.5, touched: false })),
    }
    return [pad as unknown as Gamepad, ...readGamepads().slice(1)]
  }

  private _poll(): void {
    const pads = this._read()
    const wasConnected = this.pads
    this._update(DEFAULT_SLOT, pads.find(pad => pad?.connected))
    // The slots of the gamepads that are gone have to be cleared too.
    const count = Math.max(pads.length, this._slots.length - 1)
    for (let index = 0; index < count; index++)
      this._update(getSlot(index), pads[index])

    // Once everything is up to date, for the listeners that read it.
    const isConnected = this.pads
    for (const info of wasConnected) {
      if (!isConnected.includes(info))
        this._engine.emit('gamepadDisconnected', info)
    }
    for (const info of isConnected) {
      if (!wasConnected.includes(info))
        this._engine.emit('gamepadConnected', info)
    }
  }

  private _update(slotIndex: number, pad: Gamepad | null | undefined): void {
    const slot = this._slots[slotIndex] ??= { info: null, axes: [0, 0, 0, 0], buttons: [] }
    const connected = pad?.connected ? pad : null

    if (!connected)
      slot.info = null
    else if (slot.info?.index !== connected.index || slot.info.id !== connected.id)
      slot.info = { index: connected.index, id: connected.id }

    this._readStick(slot.axes, connected, AXES.LEFT_X, AXES.LEFT_Y)
    this._readStick(slot.axes, connected, AXES.RIGHT_X, AXES.RIGHT_Y)

    const firstKey = slotIndex * CONTROLS.length
    for (let i = 0; i < BUTTON_COUNT; i++) {
      const button = connected?.buttons[i]
      slot.buttons[i] = button?.value ?? (button?.pressed ? 1 : 0)
      this._setDown(firstKey + i, button?.pressed ?? false)
    }
    for (let i = 0; i < DIRECTIONS.length; i++) {
      const key = firstKey + BUTTON_COUNT + i
      const value = slot.axes[i >> 1] * (i % 2 === 0 ? -1 : 1)
      this._setDown(key, value > (this._state.isDown(key) ? DIRECTION_RELEASED : DIRECTION_PRESSED))
    }
  }

  private _setDown(key: number, isDown: boolean): void {
    if (isDown)
      this._state.press(key)
    else
      this._state.release(key)
  }

  /** Both axes together: a deadzone on each one would pull the stick towards the four directions. */
  private _readStick(axes: number[], pad: Gamepad | null, xAxis: number, yAxis: number): void {
    const x = pad?.axes[xAxis] ?? 0
    const y = pad?.axes[yAxis] ?? 0
    const distance = Math.hypot(x, y)
    const value = Math.min(1, Math.max(0, distance - this._deadzone) / (1 - this._deadzone))
    axes[xAxis] = value > 0 ? x / distance * value : 0
    axes[yAxis] = value > 0 ? y / distance * value : 0
  }
}

function getSlot(pad?: number): number {
  return pad === undefined ? DEFAULT_SLOT : pad + 1
}

function getKey(control: string, pad?: number): number {
  const index = CONTROLS.indexOf(control)
  // Nothing has a negative key. Without this, an unknown control would be the last one of another gamepad.
  return index === -1 ? -1 : getSlot(pad) * CONTROLS.length + index
}

function readGamepads(): readonly (Gamepad | null)[] {
  try {
    return typeof navigator === 'undefined' ? [] : [...navigator.getGamepads?.() ?? []]
  }
  catch {
    // A page in a frame needs a permission to read the gamepads.
    return []
  }
}

/**
 * A Plugin that reads the gamepads.
 *
 * All functions read the first connected gamepad, unless they are given the index of another one.
 * That first gamepad is also in `engine.inputs`, where the controls are the names of the buttons,
 * of the axes, and the directions of the sticks such as `LEFT_X-`.
 *
 * @example
 * ```ts
 * engine.use(gamepadPlugin({ deadzone: 0.2 }))
 * engine.on('gamepadDisconnected', () => engine.pause())
 * ```
 */
export function gamepadPlugin({ deadzone = 0.15 }: GamepadPluginOptions = {}): Plugin {
  return {
    id: 'gamepad',
    install(engine) {
      if (!(deadzone >= 0 && deadzone < 1))
        throw new RangeError(`The deadzone of the gamepad must be at least 0 and less than 1, got ${deadzone}`)

      const gamepad = new GamepadReader(engine, deadzone)
      const unknown = new Set<string>()

      function check(control: string): string {
        if (!CONTROLS.includes(control) && !(control in AXES) && !unknown.has(control)) {
          unknown.add(control)
          console.warn(`The gamepad has no control "${control}": use one of ${[...CONTROLS, ...AXIS_NAMES].join(', ')}`)
        }
        return control
      }

      engine.context.gamepad = gamepad
      engine.inputs.set('gamepad', {
        isDown: control => gamepad.isDown(check(control)),
        isPressed: control => gamepad.isPressed(check(control)),
        isReleased: control => gamepad.isReleased(check(control)),
        getValue: (control) => {
          if (check(control) in AXES)
            return gamepad.getAxis(control as AxisName)
          const value = control in BUTTONS
            ? gamepad.getButton(control as ButtonName)
            : Math.max(0, gamepad.getAxis(control.slice(0, -1) as AxisName) * (control.endsWith('-') ? -1 : 1))
          // A fixed step can see a press that is already over.
          return value || (gamepad.isDown(control) ? 1 : 0)
        },
        getActive: () => CONTROLS.filter(control => gamepad.isDown(control)),
        simulate: (control, value) => {
          if (CONTROLS.includes(check(control)) || control in AXES)
            gamepad.simulate(control, value)
        },
      })

      return () => {
        engine.inputs.delete('gamepad')
        delete engine.context.gamepad
      }
    },
  }
}

// Helpers

/**
 * Checks if a gamepad button is currently held down, or a stick pushed in a direction.
 *
 * @example
 * ```ts
 * if (isPadDown(engine, 'A')) { ... }
 * if (isPadDown(engine, 'A', 1)) { ... } // The second gamepad
 * ```
 *
 * @param engine The engine.
 * @param button A button, or a direction of a stick such as `LEFT_X-`.
 * @param pad The index of a gamepad, see {@link getPads}. Defaults to the first one that is connected.
 */
export function isPadDown(engine: Engine, button: ButtonName | StickDirection, pad?: number): boolean {
  return engine.context.gamepad?.isDown(button, pad) ?? false
}

/**
 * Checks if a gamepad button was just pressed.
 * A press is seen once by `fixed-step` systems and once by the other ones, at any frame rate.
 *
 * @example
 * ```ts
 * if (isPadPressed(engine, 'START')) { ... }
 * if (isPadPressed(engine, 'LEFT_Y-')) { ... } // Up, in a menu
 * ```
 */
export function isPadPressed(engine: Engine, button: ButtonName | StickDirection, pad?: number): boolean {
  return engine.context.gamepad?.isPressed(button, pad) ?? false
}

/**
 * Checks if a gamepad button was just released. Unplugging the gamepad releases its buttons.
 */
export function isPadReleased(engine: Engine, button: ButtonName | StickDirection, pad?: number): boolean {
  return engine.context.gamepad?.isReleased(button, pad) ?? false
}

/**
 * Gets the current float value (-1 to 1) of a gamepad axis. Left and up are negative.
 * It is 0 while the stick is in its deadzone, and a stick pushed in a diagonal is not faster.
 *
 * @example
 * ```ts
 * const speed = getAxis(engine, 'LEFT_X')
 * ```
 */
export function getAxis(engine: Engine, axis: AxisName, pad?: number): number {
  return engine.context.gamepad?.getAxis(axis, pad) ?? 0
}

/**
 * Gets how far a trigger is pressed, from 0 to 1.
 *
 * @example
 * ```ts
 * const throttle = getTrigger(engine, 'RT')
 * ```
 */
export function getTrigger(engine: Engine, trigger: TriggerName, pad?: number): number {
  return engine.context.gamepad?.getButton(trigger, pad) ?? 0
}

/**
 * Gets the connected gamepads. Listen to the `gamepadConnected` and `gamepadDisconnected` events
 * of the engine to know when it changes.
 *
 * @example
 * ```ts
 * const [first, second] = getPads(engine)
 * if (second && isPadPressed(engine, 'START', second.index))
 *   addPlayer(second.index)
 * ```
 */
export function getPads(engine: Engine): readonly PadInfo[] {
  return engine.context.gamepad?.pads ?? []
}

/**
 * Makes a gamepad vibrate. Does nothing when the browser or the gamepad cannot.
 *
 * @example
 * ```ts
 * vibratePad(engine, { duration: 300, strong: 0.5 })
 * ```
 */
export function vibratePad(engine: Engine, { duration = 200, strong = 1, weak = 1, pad }: VibrationOptions = {}): void {
  if (!engine.context.gamepad)
    return
  const gamepad = readGamepads().find(candidate => candidate?.connected && (pad === undefined || candidate.index === pad))
  // It fails when the gamepad has no motor, or when another vibration takes over.
  gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { duration, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => {})
}
