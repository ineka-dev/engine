import type { Engine } from './Engine'

interface InputView<T> {
  down: Set<T>
  pressed: Set<T>
  released: Set<T>
}

function createView<T>(): InputView<T> {
  return { down: new Set(), pressed: new Set(), released: new Set() }
}

function moveInto<T>(source: Set<T>, target: Set<T>): void {
  target.clear()
  for (const item of source)
    target.add(item)
  source.clear()
}

export interface InputStateOptions {
  /** The name of the system that updates the state. */
  name: string
  /** Called at the start of each frame, for devices that have to be polled. */
  poll?: () => void
}

/**
 * The buttons of an input device, for plugins that add one.
 *
 * Frames and fixed steps do not run at the same rate, so each has its own view of what was
 * just pressed. A press is seen by exactly one `fixed-step` and by exactly one frame,
 * whatever the refresh rate, even when the button is released before the next frame.
 */
export class InputState<T> {
  private _held = new Set<T>()
  /** What happened since the last frame. */
  private _nextFrame = createView<T>()
  /** What happened since the last fixed step. */
  private _nextFixed = createView<T>()
  private _frame = createView<T>()
  private _fixed = createView<T>()

  constructor(private readonly _engine: Engine, options: InputStateOptions) {
    _engine.addSystem('input', () => {
      options.poll?.()
      this._beginFrame()
    }, { name: options.name })
    _engine.on('beforeFixedStep', () => this._beginFixedStep())
  }

  /** Records that a button went down. */
  public press(button: T): void {
    if (this._held.has(button))
      return
    this._held.add(button)
    this._nextFrame.pressed.add(button)
  }

  /** Records that a button went up. */
  public release(button: T): void {
    if (this._held.delete(button))
      this._nextFrame.released.add(button)
  }

  /** Releases every button, for when the device stops sending events. */
  public releaseAll(): void {
    for (const button of [...this._held])
      this.release(button)
  }

  /** Whether a button is held down. */
  public isDown(button: T): boolean {
    return this._view.down.has(button)
  }

  /** Whether a button was just pressed. */
  public isPressed(button: T): boolean {
    return this._view.pressed.has(button)
  }

  /** Whether a button was just released. */
  public isReleased(button: T): boolean {
    return this._view.released.has(button)
  }

  private get _view(): InputView<T> {
    return this._engine.phase === 'fixed-step' ? this._fixed : this._frame
  }

  private _beginFrame(): void {
    if (this._engine.isPaused) {
      // Nothing reads the fixed steps of a paused game: a press must not wait until it resumes,
      // or the key that closes a menu would open it again.
      this._nextFixed.pressed.clear()
      this._nextFixed.released.clear()
    }
    else {
      for (const button of this._nextFrame.pressed)
        this._nextFixed.pressed.add(button)
      for (const button of this._nextFrame.released)
        this._nextFixed.released.add(button)
    }

    this._update(this._frame, this._nextFrame)
  }

  private _beginFixedStep(): void {
    this._update(this._fixed, this._nextFixed)
  }

  private _update(view: InputView<T>, next: InputView<T>): void {
    moveInto(next.pressed, view.pressed)
    moveInto(next.released, view.released)
    view.down.clear()
    for (const button of this._held)
      view.down.add(button)
    // A tap shorter than a frame still counts as down for that frame.
    for (const button of view.pressed)
      view.down.add(button)
  }
}
