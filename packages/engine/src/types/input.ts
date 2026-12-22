/**
 * A device with named controls, such as `Space` on a keyboard or `LEFT_X` on a gamepad.
 * An input plugin adds its own to `engine.inputs`, so that other packages can read any device.
 *
 * Like the ones of `InputState`, presses are seen once by `fixed-step` systems and once by the other ones.
 */
export interface InputDevice {
  isDown: (control: string) => boolean
  isPressed: (control: string) => boolean
  isReleased: (control: string) => boolean
  /** From -1 to 1 for an axis, from 0 to 1 for a button. */
  getValue: (control: string) => number
  /** The controls in use right now, to let players choose one. */
  getActive: () => string[]
  /**
   * Moves a control as if a player did, for tests and tools: 1 holds a button and 0 releases it.
   * The pointer also takes `X` and `Y`, its position in the view. The systems see it from the next frame.
   */
  simulate?: (control: string, value: number) => void
}
