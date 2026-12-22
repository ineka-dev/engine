import type { Engine, Point } from '@ineka/engine'
import { InputState } from '@ineka/engine'

/** The buttons, in the order of `PointerEvent.button`. A finger and the tip of a pen are `LEFT`. */
export const BUTTONS = ['LEFT', 'MIDDLE', 'RIGHT', 'BACK', 'FORWARD'] as const
/** The same buttons in `PointerEvent.buttons`, where the order is different. */
const BUTTON_BITS = [1, 4, 2, 8, 16]

export type PointerButton = typeof BUTTONS[number]

export const WHEEL_CONTROLS = ['WHEEL_UP', 'WHEEL_DOWN'] as const

/** A mouse, a pen or a finger over the game. */
export interface Pointer {
  /** Identifies the pointer while it is there. It is never used again for another one. */
  readonly id: number
  readonly type: 'mouse' | 'touch' | 'pen'
  /** Where it is on the screen of the game, from (0, 0) to the size of the view. */
  readonly view: Readonly<Point>
  /** Where it is in the world now: it changes when the camera moves, even if the pointer does not. */
  readonly world: Point
}

/** Pixels for each unit of `WheelEvent.deltaMode`: pixels, lines and pages. */
const WHEEL_UNITS = [1, 100 / 3, 800]

/** Room for the buttons of a pointer among the keys. The first keys, below it, are for the wheel. */
const KEYS_PER_POINTER = 8

class TrackedPointer implements Pointer {
  public readonly view: Point = { x: 0, y: 0 }
  public clientX: number = 0
  public clientY: number = 0
  public isPrimary: boolean = false
  /** When it was used last, compared to the other pointers. */
  public usedAt: number = 0
  /** False when it has left. It is kept until every phase has seen its buttons go up. */
  public isActive: boolean = true
  /** The number of fixed steps done when the frames first saw that it has left. */
  public leftAtStep: number | null = null
  /** Where the left button went down, while it is held. */
  public pressedAt: Point | null = null
  /** Where the left button went down and up for the last time. */
  public click: { from: Point, to: Point } | null = null

  constructor(
    private readonly _engine: Engine,
    public readonly id: number,
    public readonly type: Pointer['type'],
  ) {}

  public get world(): Point {
    const { x, y } = this.view
    return this._engine.context.view?.viewToWorld(x, y) ?? { x, y }
  }

  public getKey(button: number): number {
    return this.id * KEYS_PER_POINTER + button
  }
}

export interface PointerReaderOptions {
  blockContextMenu: boolean
  preventScroll: boolean
}

/** The state of the pointers in one engine. */
export class PointerReader {
  private readonly _state: InputState<number>
  /** The pointers that are there, and the ones that have just left. */
  private _pointers: TrackedPointer[] = []
  /** The pointers that are there, by the ID of the browser, which can use it again later. */
  private readonly _byBrowserId = new Map<number, TrackedPointer>()
  /** The mouse moved by tests and tools, which works without a page. */
  private _simulated: TrackedPointer | null = null
  private _nextId: number = 1
  private _useCount: number = 0
  private _stepCount: number = 0

  private _canvas: HTMLCanvasElement | null = null
  private _listeners: AbortController | null = null
  private _touchAction: string = ''

  /** The wheel follows the same rule as buttons: each phase sees a move once. */
  private readonly _wheel = { pending: 0, frame: 0, nextFixed: 0, fixed: 0 }

  constructor(private readonly _engine: Engine, private readonly _options: PointerReaderOptions) {
    _engine.on('beforeFixedStep', () => {
      this._stepCount++
      this._wheel.fixed = this._wheel.nextFixed
      this._wheel.nextFixed = 0
    })
    this._state = new InputState<number>(_engine, { name: 'pointer', poll: () => this._poll() })
    this._followView()
  }

  public get wheel(): number {
    return this._engine.phase === 'fixed-step' ? this._wheel.fixed : this._wheel.frame
  }

  /** The pointers that the current phase can see. One that has just left is there while its buttons go up. */
  public get visible(): TrackedPointer[] {
    return this._pointers.filter(pointer => pointer.isActive
      || BUTTONS.some((_, button) => this._state.isDown(pointer.getKey(button)) || this._state.isReleased(pointer.getKey(button))))
  }

  /** The pointer used last, where only the first finger counts as long as it is there. */
  public get main(): TrackedPointer | null {
    let main: TrackedPointer | null = null
    for (const pointer of this.visible) {
      if (!main || (pointer.isPrimary && (!main.isPrimary || pointer.usedAt > main.usedAt)))
        main = pointer
    }
    return main
  }

  public isDown(control: string, pointer?: Pointer): boolean {
    return this._someKey(control, pointer, key => this._state.isDown(key))
  }

  public isPressed(control: string, pointer?: Pointer): boolean {
    return this._someKey(control, pointer, key => this._state.isPressed(key))
  }

  public isReleased(control: string, pointer?: Pointer): boolean {
    return this._someKey(control, pointer, key => this._state.isReleased(key))
  }

  /** Moves the pointer to `X` and `Y` in the view, holds or releases a button, or turns the wheel. */
  public simulate(control: string, value: number): void {
    if (!this._simulated) {
      this._simulated = new TrackedPointer(this._engine, this._nextId++, 'mouse')
      this._simulated.isPrimary = true
      this._pointers.push(this._simulated)
    }
    const pointer = this._simulated
    pointer.usedAt = ++this._useCount

    const button = BUTTONS.indexOf(control as PointerButton)
    const wheel = WHEEL_CONTROLS.indexOf(control as typeof WHEEL_CONTROLS[number])
    if (control === 'X' || control === 'Y') {
      pointer.view[control === 'X' ? 'x' : 'y'] = value
    }
    else if (wheel !== -1 && value) {
      this._turnWheel(value * (wheel === 0 ? -100 : 100))
    }
    else if (button !== -1 && value) {
      this._state.press(pointer.getKey(button))
      if (button === 0)
        pointer.pressedAt = { ...pointer.view }
    }
    else if (button !== -1) {
      this._state.release(pointer.getKey(button))
      if (button === 0 && pointer.pressedAt)
        pointer.click = { from: pointer.pressedAt, to: { ...pointer.view } }
    }
  }

  public detach(): void {
    if (!this._canvas)
      return
    for (const pointer of this._byBrowserId.values()) {
      this._release(pointer)
      pointer.isActive = false
    }
    this._byBrowserId.clear()
    this._listeners?.abort()
    this._canvas.style.touchAction = this._touchAction
    this._canvas = null
  }

  private _someKey(control: string, pointer: Pointer | undefined, matches: (key: number) => boolean): boolean {
    const wheel = WHEEL_CONTROLS.indexOf(control as typeof WHEEL_CONTROLS[number])
    if (wheel !== -1)
      return matches(wheel)
    const button = BUTTONS.indexOf(control as PointerButton)
    return button !== -1
      && this._pointers.some(candidate => (!pointer || candidate === pointer) && matches(candidate.getKey(button)))
  }

  private _poll(): void {
    this._followView()

    this._pointers = this._pointers.filter((pointer) => {
      if (pointer.isActive)
        return true
      if (pointer.leftAtStep === null) {
        pointer.leftAtStep = this._stepCount
        return true
      }
      // On a fast display, several frames can go by before a fixed step sees it.
      return pointer.leftAtStep === this._stepCount && !this._engine.isPaused
    })

    // On each frame, because the canvas can move or change size under a pointer that does not move.
    if (this._byBrowserId.size > 0) {
      const rect = this._canvas!.getBoundingClientRect()
      for (const pointer of this._byBrowserId.values())
        Object.assign(pointer.view, this._toView(pointer.clientX, pointer.clientY, rect))
    }

    const wheel = this._wheel
    if (this._engine.isPaused)
      wheel.nextFixed = 0
    wheel.frame = wheel.pending
    wheel.nextFixed += wheel.pending
    wheel.pending = 0
  }

  /** The renderer can be installed after this plugin, and replaced at any time. */
  private _followView(): void {
    const canvas = this._engine.context.view?.canvas ?? null
    if (canvas === this._canvas)
      return
    this.detach()
    if (!canvas)
      return

    this._canvas = canvas
    this._listeners = new AbortController()
    const { signal } = this._listeners

    // Otherwise the browser takes over a finger that moves, to scroll the page.
    this._touchAction = canvas.style.touchAction
    canvas.style.touchAction = 'none'

    for (const type of ['pointerenter', 'pointermove', 'pointerdown', 'pointerup'] as const)
      canvas.addEventListener(type, event => this._onPointer(event), { signal })
    canvas.addEventListener('pointerleave', event => this._onLeave(event), { signal })
    canvas.addEventListener('pointercancel', event => this._onLeave(event), { signal })
    canvas.addEventListener('wheel', event => this._onWheel(event), { signal, passive: !this._options.preventScroll })
    if (this._options.blockContextMenu)
      canvas.addEventListener('contextmenu', event => event.preventDefault(), { signal })
    // Without focus, the page may not hear that a button went up.
    if (typeof window !== 'undefined')
      window.addEventListener('blur', () => this._pointers.forEach(pointer => this._release(pointer)), { signal })
  }

  private _onPointer(event: PointerEvent): void {
    let pointer = this._byBrowserId.get(event.pointerId)
    if (!pointer) {
      // The mouse is the default for the types that a browser could add.
      const type = event.pointerType === 'touch' || event.pointerType === 'pen' ? event.pointerType : 'mouse'
      pointer = new TrackedPointer(this._engine, this._nextId++, type)
      this._byBrowserId.set(event.pointerId, pointer)
      this._pointers.push(pointer)
    }
    pointer.clientX = event.clientX
    pointer.clientY = event.clientY
    pointer.isPrimary = event.isPrimary
    pointer.usedAt = ++this._useCount

    if (event.type === 'pointerdown')
      this._capture(event.pointerId)

    // Only the first button of a mouse sends `pointerdown`: the next ones come as moves. A button that
    // was already held when the pointer came over the game is not a press.
    BUTTON_BITS.forEach((bit, button) => {
      const isHeld = (event.buttons & bit) !== 0
      if (isHeld && event.button === button && event.type !== 'pointerenter')
        this._press(pointer, button)
      else if (!isHeld)
        this._releaseButton(pointer, button, true)
    })

    // A finger that is lifted is gone, unlike a mouse.
    if (event.type === 'pointerup' && pointer.type === 'touch')
      this._end(event.pointerId, pointer)
  }

  private _onLeave(event: PointerEvent): void {
    const pointer = this._byBrowserId.get(event.pointerId)
    if (!pointer)
      return
    this._release(pointer)
    this._end(event.pointerId, pointer)
  }

  private _onWheel(event: WheelEvent): void {
    if (this._options.preventScroll)
      event.preventDefault()
    this._turnWheel(event.deltaY * (WHEEL_UNITS[event.deltaMode] ?? 1))
  }

  private _turnWheel(distance: number): void {
    this._wheel.pending += distance
    if (distance !== 0) {
      const key = distance < 0 ? 0 : 1
      this._state.press(key)
      this._state.release(key)
    }
  }

  /** Keeps the events coming while a button is held, also when the pointer goes out of the canvas. */
  private _capture(browserId: number): void {
    try {
      this._canvas!.setPointerCapture(browserId)
    }
    catch {
      // The pointer is already gone, or the event was made by a script.
    }
  }

  private _press(pointer: TrackedPointer, button: number): void {
    this._state.press(pointer.getKey(button))
    if (button === 0)
      pointer.pressedAt = this._toView(pointer.clientX, pointer.clientY)
  }

  private _releaseButton(pointer: TrackedPointer, button: number, isClick: boolean): void {
    this._state.release(pointer.getKey(button))
    if (button === 0 && pointer.pressedAt) {
      pointer.click = isClick ? { from: pointer.pressedAt, to: this._toView(pointer.clientX, pointer.clientY) } : null
      pointer.pressedAt = null
    }
  }

  /** Releases every button, which is not a click: the pointer or the page has gone away. */
  private _release(pointer: TrackedPointer): void {
    BUTTONS.forEach((_, button) => this._releaseButton(pointer, button, false))
  }

  private _end(browserId: number, pointer: TrackedPointer): void {
    pointer.isActive = false
    this._byBrowserId.delete(browserId)
    // What the systems will see last is where it was at the end.
    Object.assign(pointer.view, this._toView(pointer.clientX, pointer.clientY))
  }

  /** The canvas often has another size on the page than the view. */
  private _toView(clientX: number, clientY: number, rect: DOMRect = this._canvas!.getBoundingClientRect()): Point {
    const { width, height } = this._engine.context.view ?? rect
    return {
      x: (clientX - rect.left) / (rect.width || 1) * width,
      y: (clientY - rect.top) / (rect.height || 1) * height,
    }
  }
}
