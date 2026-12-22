import type { Engine, InputDevice, Point } from '@ineka/engine'
import type { Action, ActionBindings, ActionSet, Control, VectorBindings } from './definition'
import { EngineError, findSimilarName, InputState } from '@ineka/engine'
import { DIRECTIONS } from './definition'

/** A control, split once so that it is not done on each frame. */
interface Binding {
  readonly control: Control
  readonly device: string
  readonly name: string
}

interface ActionState {
  readonly action: Action
  /** The controls: one list for a button, and one for each direction of a vector. */
  lists: Binding[][]
  /** What the game asks for. It is applied at the start of the next frame. */
  isEnabled: boolean
  isActive: boolean
  /** Controls that do not count until they are released: they were held for something else. */
  readonly ignored: Set<Control>
}

interface Listener {
  /** The controls that were already held, or null before the first frame. */
  held: Set<Control> | null
  readonly cancel: Control | null
  readonly devices: readonly string[] | undefined
  readonly resolve: (control: Control | null) => void
}

export interface WaitForControlOptions {
  /**
   * The control that stops waiting. Set it to null to let the player choose any control.
   * @default 'keyboard:Escape'
   */
  cancel?: Control | null
  /** Only accept controls of these devices, such as `['gamepad']`. */
  devices?: readonly string[]
  /** Stops waiting when it is aborted. */
  signal?: AbortSignal
}

/** An action as tools see it. */
export interface ActionInfo {
  /** With its set, as in `gameplay.jump`. */
  name: string
  kind: Action['kind']
  isEnabled: boolean
  bindings: ActionBindings
}

/** Bindings as plain JSON, by set then by action. */
export type SavedBindings = Record<string, Record<string, ActionBindings>>

function toBinding(control: Control): Binding {
  const separator = control.indexOf(':')
  return { control, device: control.slice(0, separator), name: control.slice(separator + 1) }
}

function toLists(bindings: ActionBindings): Binding[][] {
  const lists = isList(bindings) ? [bindings] : DIRECTIONS.map(direction => bindings[direction] ?? [])
  return lists.map(controls => [...new Set(controls)].map(toBinding))
}

function isList(bindings: ActionBindings): bindings is readonly Control[] {
  return Array.isArray(bindings)
}

function getControls(list: readonly Binding[]): Control[] {
  return list.map(({ control }) => control)
}

/** The state of the actions in one engine. */
export class ActionsReader {
  private readonly _states = new Map<Action, ActionState>()
  private readonly _input: InputState<Action>
  /** The devices that were looked for and not found. */
  private readonly _checkedDevices = new Set<string>()
  private _listener: Listener | null = null

  constructor(private readonly _engine: Engine, sets: readonly ActionSet[]) {
    const names = new Set<string>()
    for (const set of sets) {
      const actions = Object.values(set)
      const name = actions[0]?.set
      if (names.has(name))
        throw new EngineError(_engine, 'ENGINE:FAILURE', `Two sets of actions are named "${name}": give each one its own name`)
      names.add(name)
      for (const action of actions)
        this._states.set(action, { action, lists: toLists(action.defaults), isEnabled: true, isActive: true, ignored: new Set() })
    }

    // `InputState` does not choose when it runs: this system comes between the devices and it.
    _engine.addSystem('input', () => this._read(), {
      name: 'read-actions',
      after: ['keyboard', 'gamepad', 'pointer'],
      before: 'actions',
    })
    this._input = new InputState<Action>(_engine, { name: 'actions' })
  }

  public isDown(action: Action): boolean {
    return this._input.isDown(this._get(action).action)
  }

  public isPressed(action: Action): boolean {
    return this._input.isPressed(this._get(action).action)
  }

  public isReleased(action: Action): boolean {
    return this._input.isReleased(this._get(action).action)
  }

  public getValue(action: Action): number {
    const state = this._get(action)
    return state.isActive ? this._getListValue(state, 0) : 0
  }

  public getVector(action: Action): Point {
    const state = this._get(action)
    if (!state.isActive)
      return { x: 0, y: 0 }
    const x = this._getListValue(state, 1) - this._getListValue(state, 0)
    const y = this._getListValue(state, 3) - this._getListValue(state, 2)
    // Two keys at once would go 1.4 times as fast as one.
    const length = Math.max(1, Math.hypot(x, y))
    return { x: x / length, y: y / length }
  }

  /** What the player can do, for tools. */
  public describe(): ActionInfo[] {
    return Array.from(this._states.values(), ({ action, isEnabled }) => ({
      name: `${action.set}.${action.name}`,
      kind: action.kind,
      isEnabled,
      bindings: this.getBindings(action),
    }))
  }

  public setEnabled(set: ActionSet, isEnabled: boolean): void {
    for (const action of Object.values(set))
      this._get(action).isEnabled = isEnabled
  }

  public getBindings(action: Action): ActionBindings {
    const { lists } = this._get(action)
    return action.kind === 'button'
      ? getControls(lists[0])
      : Object.fromEntries(DIRECTIONS.map((direction, index) => [direction, getControls(lists[index])]))
  }

  public setBindings(action: Action, bindings: ActionBindings): void {
    const state = this._get(action)
    this._setLists(state, toLists(bindings))
  }

  public replaceBinding(action: Action, from: Control, to: Control): void {
    const state = this._get(action)
    if (!state.lists.some(list => getControls(list).includes(from)))
      throw new EngineError(this._engine, 'ENGINE:FAILURE', `Cannot replace ${from}: ${action.set}.${action.name} does not use it`)
    this._setLists(state, state.lists.map((list) => {
      const controls = getControls(list)
      return controls.includes(from)
        ? [...new Set(controls.map(control => control === from ? to : control))].map(toBinding)
        : list
    }))
  }

  public resetBindings(target?: Action | ActionSet): void {
    const actions = !target ? this._states.keys() : isAction(target) ? [target] : Object.values(target)
    for (const action of actions)
      this.setBindings(action, action.defaults)
  }

  public findConflicts(set: ActionSet, control: Control): Action[] {
    return Object.values(set).filter(action => this._get(action).lists.some(list => getControls(list).includes(control)))
  }

  public save(): SavedBindings {
    const saved: SavedBindings = {}
    for (const { action, lists } of this._states.values()) {
      const isDefault = JSON.stringify(lists) === JSON.stringify(toLists(action.defaults))
      if (!isDefault)
        (saved[action.set] ??= {})[action.name] = this.getBindings(action)
    }
    return saved
  }

  public load(saved: SavedBindings | null | undefined): void {
    for (const { action } of this._states.values()) {
      const bindings: unknown = saved?.[action.set]?.[action.name]
      this.setBindings(action, areBindings(action, bindings) ? bindings : action.defaults)
    }
  }

  public waitForControl({ cancel = 'keyboard:Escape', devices, signal }: WaitForControlOptions = {}): Promise<Control | null> {
    this.stopWaiting()
    return new Promise((resolve) => {
      if (signal?.aborted)
        return resolve(null)
      const listener: Listener = { held: null, cancel, devices, resolve }
      this._listener = listener
      signal?.addEventListener('abort', () => {
        if (this._listener === listener)
          this.stopWaiting()
      }, { once: true })
    })
  }

  public stopWaiting(control: Control | null = null): void {
    const listener = this._listener
    this._listener = null
    listener?.resolve(control)
  }

  private _get(action: Action): ActionState {
    const state = this._states.get(action)
    if (!state)
      throw new EngineError(this._engine, 'ENGINE:FAILURE', `The action ${action.set}.${action.name} is not in this engine: give its set to actionsPlugin`)
    return state
  }

  private _getDevice(binding: Binding): InputDevice | undefined {
    const device = this._engine.inputs.get(binding.device)
    if (!device && !this._checkedDevices.has(binding.device)) {
      this._checkedDevices.add(binding.device)
      // A device that is not installed is not a problem, but a mistake in its name is.
      const meant = findSimilarName(binding.device, this._engine.inputs.keys())
      if (meant)
        console.warn(`No device is called "${binding.device}", used by the control "${binding.control}": did you mean "${meant}"?`)
    }
    return device
  }

  private _getListValue({ lists, ignored }: ActionState, index: number): number {
    let value = 0
    for (const binding of lists[index]) {
      if (!ignored.has(binding.control))
        value = Math.max(value, this._getDevice(binding)?.getValue(binding.name) ?? 0)
    }
    return value
  }

  private _setLists(state: ActionState, lists: Binding[][]): void {
    const previous = new Set(state.lists.flatMap(getControls))
    state.lists = lists
    // Choosing a control that is held must not use it at once.
    this._ignoreHeld(state, binding => !previous.has(binding.control))
  }

  /** A direction can already be held when the game resumes, but a button has to be pressed again. */
  private _ignoreHeld({ action, lists, ignored }: ActionState, matches: (binding: Binding) => boolean = () => true): void {
    if (action.kind !== 'button')
      return
    for (const binding of lists[0]) {
      if (matches(binding) && this._getDevice(binding)?.isDown(binding.name))
        ignored.add(binding.control)
    }
  }

  private _read(): void {
    const isWaiting = this._listen()
    for (const state of this._states.values())
      this._update(state, state.isEnabled && !isWaiting)
  }

  private _update(state: ActionState, isActive: boolean): void {
    const { action, lists, ignored } = state
    for (const control of ignored) {
      const binding = toBinding(control)
      const device = this._getDevice(binding)
      if (!device?.isDown(binding.name) || device.isPressed(binding.name))
        ignored.delete(control)
    }
    if (isActive && !state.isActive)
      this._ignoreHeld(state)
    state.isActive = isActive

    let isDown = false
    let isHeld = false
    if (isActive) {
      for (const list of lists) {
        for (const binding of list) {
          const device = this._getDevice(binding)
          if (!device?.isDown(binding.name) || ignored.has(binding.control))
            continue
          isDown = true
          // Otherwise it went up and down again since the last frame.
          isHeld ||= !(device.isPressed(binding.name) && device.isReleased(binding.name))
        }
      }
    }
    // One press for the action, whatever the number of controls that hold it.
    if (!isHeld)
      this._input.release(action)
    if (isDown)
      this._input.press(action)
  }

  /** Looks for the control that the player chooses. Returns whether the actions have to wait. */
  private _listen(): boolean {
    const listener = this._listener
    if (!listener)
      return false

    const active: Control[] = []
    for (const [id, device] of this._engine.inputs)
      active.push(...device.getActive().map(name => `${id}:${name}` as const))

    // Not the key or the click that opened the choice.
    if (!listener.held) {
      listener.held = new Set(active)
      return true
    }
    for (const control of listener.held) {
      if (!active.includes(control))
        listener.held.delete(control)
    }

    const chosen = active.find(control => !listener.held!.has(control)
      && (control === listener.cancel || !listener.devices || listener.devices.includes(toBinding(control).device)))
    if (chosen)
      this.stopWaiting(chosen === listener.cancel ? null : chosen)
    return true
  }
}

function isAction(target: Action | ActionSet): target is Action {
  return typeof target.kind === 'string'
}

/** Saved data can come from another version of the game, or be edited by hand. */
function areBindings(action: Action, bindings: unknown): bindings is ActionBindings {
  if (action.kind === 'button')
    return areControls(bindings)
  return typeof bindings === 'object' && bindings !== null && !Array.isArray(bindings)
    && DIRECTIONS.every(direction => areControls((bindings as VectorBindings)[direction] ?? []))
}

function areControls(controls: unknown): controls is Control[] {
  return Array.isArray(controls) && controls.every(control => typeof control === 'string' && control.includes(':'))
}
