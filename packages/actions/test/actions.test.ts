import type { SystemPhase } from '@ineka/engine'
import type { Action } from '../src'
import { Engine } from '@ineka/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// The real devices, to check that they work together. The package itself does not import them.
import { gamepadPlugin } from '../../gamepad/src'
import { keyboardPlugin } from '../../keyboard/src'
import { pointerPlugin } from '../../pointer/src'
import {
  actionsPlugin,
  defineActions,
  findConflicts,
  getActionValue,
  getActionVector,
  getBindings,
  isActionDown,
  isActionPressed,
  isActionReleased,
  loadBindings,
  replaceBinding,
  resetBindings,
  saveBindings,
  setActionsEnabled,
  setBindings,
  waitForControl,
} from '../src'

const Gameplay = defineActions('gameplay', {
  jump: ['keyboard:Space', 'gamepad:A', 'pointer:LEFT'],
  fire: ['keyboard:Enter', 'gamepad:RT'],
  move: {
    left: ['keyboard:KeyA', 'keyboard:ArrowLeft', 'gamepad:LEFT_X-'],
    right: ['keyboard:KeyD', 'keyboard:ArrowRight', 'gamepad:LEFT_X+'],
    up: ['keyboard:KeyW', 'keyboard:ArrowUp', 'gamepad:LEFT_Y-'],
    down: ['keyboard:KeyS', 'keyboard:ArrowDown', 'gamepad:LEFT_Y+'],
  },
})

const Menu = defineActions('menu', {
  confirm: ['keyboard:Enter', 'gamepad:A'],
})

const pad = { connected: true, index: 0, id: 'pad', axes: [0, 0, 0, 0], buttons: [] as { pressed: boolean, value: number }[] }

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('navigator', { getGamepads: () => [pad] })
  pad.axes = [0, 0, 0, 0]
  pad.buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
})
afterEach(() => void vi.unstubAllGlobals())

function key(type: 'down' | 'up', ...codes: string[]): void {
  for (const code of codes)
    window.dispatchEvent(Object.assign(new Event(`key${type}`), { code }))
}

function setButton(index: number, value: number): void {
  pad.buttons[index] = { pressed: value > 0.1, value }
}

function setup(): { engine: Engine, frame: (count?: number) => void } {
  // The actions come first on purpose: the order must not matter.
  const engine = new Engine()
    .use(actionsPlugin([Gameplay, Menu]))
    .use(keyboardPlugin())
    .use(gamepadPlugin())
  let now = 0
  const frame = (count = 1): void => {
    for (let i = 0; i < count; i++)
      engine.step(now += 1000 / 60)
  }
  frame()
  return { engine, frame }
}

function read(engine: Engine, action: Action): string {
  return [
    isActionPressed(engine, action) && 'pressed',
    isActionDown(engine, action) && 'down',
    isActionReleased(engine, action) && 'released',
  ].filter(Boolean).join(' ')
}

describe('buttons', () => {
  it('are pressed by any device, on the frame of the device', () => {
    const { engine, frame } = setup()
    key('down', 'Space')
    frame()
    expect(read(engine, Gameplay.jump)).toBe('pressed down')
    key('up', 'Space')
    frame()
    expect(read(engine, Gameplay.jump)).toBe('released')
    setButton(0, 1)
    frame()
    expect(read(engine, Gameplay.jump)).toBe('pressed down')
  })

  it('are pressed by a tap', () => {
    const canvas = Object.assign(new EventTarget(), {
      style: {},
      setPointerCapture: () => {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    })
    const { engine, frame } = setup()
    engine.context.view = { canvas, width: 100, height: 100 } as never
    engine.use(pointerPlugin())
    for (const [type, buttons] of [['pointerdown', 1], ['pointerup', 0]] as const)
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 5, pointerType: 'touch', button: 0, buttons, clientX: 0, clientY: 0 }))
    frame()
    expect(read(engine, Gameplay.jump)).toBe('pressed down')
    frame()
    expect(read(engine, Gameplay.jump)).toBe('released')
  })

  it('are pressed once by two devices, until both are released', () => {
    const { engine, frame } = setup()
    const seen: string[] = []
    engine.addSystem('step', () => seen.push(read(engine, Gameplay.jump)), { name: 'record' })
    key('down', 'Space')
    frame()
    setButton(0, 1)
    frame()
    setButton(0, 0)
    frame()
    setButton(0, 1)
    key('up', 'Space')
    frame()
    setButton(0, 0)
    frame()
    expect(seen).toEqual(['pressed down', 'down', 'down', 'down', 'released'])
  })

  it('see a control that went up and down again between two frames', () => {
    const { engine, frame } = setup()
    key('down', 'Space')
    frame()
    key('up', 'Space')
    key('down', 'Space')
    frame()
    expect(read(engine, Gameplay.jump)).toBe('pressed down released')

    // But not while another control holds the action.
    setButton(0, 1)
    frame()
    key('up', 'Space')
    key('down', 'Space')
    frame()
    expect(read(engine, Gameplay.jump)).toBe('down')
  })

  it('have a value', () => {
    const { engine, frame } = setup()
    setButton(7, 0.4)
    frame()
    expect(getActionValue(engine, Gameplay.fire)).toBe(0.4)
    key('down', 'Enter')
    frame()
    expect(getActionValue(engine, Gameplay.fire)).toBe(1)
  })

  it('are released when the device is gone', () => {
    const { engine, frame } = setup()
    key('down', 'Space')
    frame()
    window.dispatchEvent(new Event('blur'))
    frame()
    expect(read(engine, Gameplay.jump)).toBe('released')
    key('down', 'Space')
    frame()
    engine.uninstall('keyboard')
    frame()
    expect(read(engine, Gameplay.jump)).toBe('released')
  })
})

describe('vectors', () => {
  it('are not faster in a diagonal, and cancel opposite directions', () => {
    const { engine, frame } = setup()
    key('down', 'KeyD')
    frame()
    expect(getActionVector(engine, Gameplay.move)).toEqual({ x: 1, y: 0 })
    key('down', 'KeyW')
    frame()
    const { x, y } = getActionVector(engine, Gameplay.move)
    expect([x, y]).toEqual([expect.closeTo(Math.SQRT1_2), expect.closeTo(-Math.SQRT1_2)])
    key('down', 'ArrowLeft', 'ArrowRight')
    frame()
    expect(getActionVector(engine, Gameplay.move)).toEqual({ x: 0, y: -1 })
  })

  it('keep the slow moves of a stick', () => {
    const { engine, frame } = setup()
    pad.axes = [0.4, 0, 0, 0]
    frame()
    const { x } = getActionVector(engine, Gameplay.move)
    expect(x).toBeGreaterThan(0.2)
    expect(x).toBeLessThan(0.4)
  })
})

describe.each([30, 60, 144, 240])('at %i Hz', (rate) => {
  it.each(['step', 'fixed-step'] satisfies SystemPhase[])('a tap shorter than a frame is seen once by %s', (phase) => {
    const { engine } = setup()
    let now = 1000
    engine.step(now)
    let [presses, releases, moves] = [0, 0, 0]
    engine.addSystem(phase, () => {
      presses += isActionPressed(engine, Gameplay.jump) ? 1 : 0
      releases += isActionReleased(engine, Gameplay.jump) ? 1 : 0
      moves += getActionVector(engine, Gameplay.move).x > 0 ? 1 : 0
    }, { name: 'record' })
    const count = 5
    for (let tap = 0; tap < count; tap++) {
      key('down', 'Space', 'KeyD')
      key('up', 'Space', 'KeyD')
      for (let i = 0; i < rate / 10; i++)
        engine.step(now += 1000 / rate)
    }
    expect([presses, releases]).toEqual([count, count])
    expect(moves).toBeGreaterThanOrEqual(count)
  })
})

describe('sets', () => {
  it('can be turned off, which releases what is held', () => {
    const { engine, frame } = setup()
    key('down', 'Space', 'KeyD')
    frame()
    setActionsEnabled(engine, Gameplay, false)
    frame()
    expect(read(engine, Gameplay.jump)).toBe('released')
    expect(getActionVector(engine, Gameplay.move)).toEqual({ x: 0, y: 0 })
    frame()
    expect(read(engine, Gameplay.jump)).toBe('')
  })

  it('do not use the button that turned them on, but do use a held direction', () => {
    const { engine, frame } = setup()
    setActionsEnabled(engine, Gameplay, false)
    frame()
    key('down', 'Enter', 'KeyD')
    frame()
    expect(read(engine, Menu.confirm)).toBe('pressed down')
    setActionsEnabled(engine, Menu, false)
    setActionsEnabled(engine, Gameplay, true)
    frame(2)
    expect([read(engine, Gameplay.fire), getActionValue(engine, Gameplay.fire), getActionVector(engine, Gameplay.move).x]).toEqual(['', 0, 1])
    key('up', 'Enter')
    frame()
    key('down', 'Enter')
    frame()
    expect(read(engine, Gameplay.fire)).toBe('pressed down')
  })

  it('work while the game is paused, and leave no press for later', () => {
    const { engine, frame } = setup()
    const steps: string[] = []
    engine.addSystem('fixed-step', () => steps.push(read(engine, Menu.confirm)), { name: 'record' })
    engine.pause()
    key('down', 'Enter')
    frame()
    expect(isActionPressed(engine, Menu.confirm)).toBe(true)
    key('up', 'Enter')
    frame(2)
    engine.resume()
    frame(2)
    expect(steps.length).toBeGreaterThan(0)
    expect(steps.filter(Boolean)).toEqual([])
  })

  it('need different names', () => {
    expect(() => new Engine().use(actionsPlugin([Menu, defineActions('menu', { open: [] })]))).toThrow('named "menu"')
  })
})

describe('rebinding', () => {
  it('waits for a new control, without playing at the same time', async () => {
    const { engine, frame } = setup()
    key('down', 'Enter')
    frame()
    const promise = waitForControl(engine)
    frame(2)
    expect(read(engine, Gameplay.fire)).toBe('')
    key('up', 'Enter')
    frame()
    key('down', 'KeyJ')
    frame()
    expect(await promise).toBe('keyboard:KeyJ')

    replaceBinding(engine, Gameplay.jump, 'keyboard:Space', 'keyboard:KeyJ')
    frame()
    expect(read(engine, Gameplay.jump)).toBe('')
    key('up', 'KeyJ')
    frame()
    key('down', 'KeyJ')
    frame()
    expect(read(engine, Gameplay.jump)).toBe('pressed down')
  })

  it('can choose a stick, and only some devices', async () => {
    const { engine, frame } = setup()
    const promise = waitForControl(engine, { devices: ['gamepad'] })
    frame()
    key('down', 'KeyJ')
    frame()
    pad.axes = [0, -1, 0, 0]
    frame()
    expect(await promise).toBe('gamepad:LEFT_Y-')
  })

  it('can be cancelled', async () => {
    const { engine, frame } = setup()
    const byKey = waitForControl(engine, { devices: ['gamepad'] })
    frame()
    key('down', 'Escape')
    frame()
    expect(await byKey).toBeNull()
    key('up', 'Escape')

    const escape = waitForControl(engine, { cancel: null })
    frame()
    key('down', 'Escape')
    frame()
    expect(await escape).toBe('keyboard:Escape')

    const controller = new AbortController()
    const bySignal = waitForControl(engine, { signal: controller.signal })
    controller.abort()
    expect(await bySignal).toBeNull()
    expect(await waitForControl(engine, { signal: controller.signal })).toBeNull()

    const replaced = waitForControl(engine)
    const uninstalled = waitForControl(engine)
    expect(await replaced).toBeNull()
    engine.uninstall('actions')
    expect(await uninstalled).toBeNull()
  })

  it('replaces a control in its direction, and finds conflicts', () => {
    const { engine, frame } = setup()
    replaceBinding(engine, Gameplay.move, 'keyboard:KeyA', 'keyboard:KeyQ')
    expect(getBindings(engine, Gameplay.move).left).toEqual(['keyboard:KeyQ', 'keyboard:ArrowLeft', 'gamepad:LEFT_X-'])
    key('down', 'KeyQ')
    frame()
    expect(getActionVector(engine, Gameplay.move)).toEqual({ x: -1, y: 0 })

    expect(findConflicts(engine, Gameplay, 'keyboard:KeyQ')).toEqual([Gameplay.move])
    expect(findConflicts(engine, Gameplay, 'keyboard:KeyA')).toEqual([])
    expect(findConflicts(engine, Menu, 'keyboard:Enter')).toEqual([Menu.confirm])
    expect(() => replaceBinding(engine, Gameplay.jump, 'keyboard:KeyZ', 'keyboard:KeyY')).toThrow('gameplay.jump does not use it')

    replaceBinding(engine, Gameplay.fire, 'keyboard:Enter', 'gamepad:RT')
    expect(getBindings(engine, Gameplay.fire)).toEqual(['gamepad:RT'])
  })

  it('saves what has changed as JSON, and restores it', () => {
    const { engine } = setup()
    expect(saveBindings(engine)).toEqual({})
    setBindings(engine, Gameplay.jump, ['keyboard:KeyJ'])
    replaceBinding(engine, Gameplay.move, 'keyboard:KeyA', 'keyboard:KeyQ')
    const json = JSON.stringify(saveBindings(engine))
    expect(Object.keys(JSON.parse(json).gameplay)).toEqual(['jump', 'move'])

    const { engine: next } = setup()
    setBindings(next, Menu.confirm, [])
    loadBindings(next, JSON.parse(json))
    expect(getBindings(next, Gameplay.jump)).toEqual(['keyboard:KeyJ'])
    expect(getBindings(next, Gameplay.move)).toEqual(getBindings(engine, Gameplay.move))
    expect(getBindings(next, Menu.confirm)).toEqual(Menu.confirm.defaults)

    resetBindings(next, Gameplay.jump)
    expect(Object.keys(saveBindings(next).gameplay)).toEqual(['move'])
    resetBindings(next, Gameplay)
    expect(saveBindings(next)).toEqual({})
  })

  it.each([null, undefined, 3, 'text', { gameplay: null }, { gameplay: { jump: 'keyboard:KeyJ', fire: [3], move: [] } }, { gameplay: { move: { left: ['KeyA'] } } }])('ignores saved data that is not valid: %j', (saved) => {
    const { engine } = setup()
    loadBindings(engine, saved as never)
    expect(saveBindings(engine)).toEqual({})
  })

  it('does not change the defaults through what it returns', () => {
    const { engine } = setup()
    getBindings(engine, Gameplay.jump).push('keyboard:KeyX')
    getBindings(engine, Gameplay.move).left.length = 0
    expect(saveBindings(engine)).toEqual({})
    expect(Gameplay.jump.defaults).toHaveLength(3)
  })
})

describe('names', () => {
  it('are checked by the compiler', () => {
    const { engine } = setup()
    // @ts-expect-error There is no such action.
    expect(() => isActionDown(engine, Gameplay.jmp)).toThrow()
    // @ts-expect-error A vector has no single value.
    getActionValue(engine, Gameplay.move)
    // @ts-expect-error A button has no direction.
    expect(() => getActionVector(engine, Gameplay.jump)).toThrow()
    // @ts-expect-error A control needs a device.
    setBindings(engine, Gameplay.jump, ['Space'])
    // @ts-expect-error There is no such direction.
    expect(() => defineActions('other', { move: { lefft: ['keyboard:KeyA'] } })).toThrow('no direction "lefft"')
  })

  it('say what to do about a set that is not installed', () => {
    const { engine } = setup()
    const Other = defineActions('other', { wave: ['keyboard:KeyG'] })
    expect(() => isActionDown(engine, Other.wave)).toThrow('give its set to actionsPlugin')
  })
})

it('leaves nothing behind when it is uninstalled', () => {
  const { engine, frame } = setup()
  key('down', 'Space')
  frame()
  engine.uninstall('actions')
  frame()
  expect([isActionDown(engine, Gameplay.jump), getActionVector(engine, Gameplay.move), 'actions' in engine.context]).toEqual([false, { x: 0, y: 0 }, false])
  expect(engine.systems.some(({ name }) => name.includes('actions'))).toBe(false)
  expect(() => saveBindings(engine)).toThrow('install actionsPlugin first')
})

it('tells about a misspelled device or key, once', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const engine = new Engine()
  const set = defineActions('misspelled', { jump: ['keybord:KeyA', 'keyboard:Spcae', 'gamepad:A'] })
  engine.use(keyboardPlugin())
  engine.use(actionsPlugin([set]))
  for (let i = 1; i < 5; i++)
    engine.step(i * 20)
  // The gamepad is only not installed, which is fine.
  expect(warn.mock.calls.flat()).toEqual([
    expect.stringContaining('did you mean "keyboard"?'),
    expect.stringContaining('use "Space"'),
  ])
})
