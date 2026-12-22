import { Engine } from '@ineka/engine'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUTTONS, gamepadPlugin, getAxis, getPads, getTrigger, isPadDown, isPadPressed, isPadReleased, vibratePad } from '../src'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

interface FakePad {
  connected: boolean
  index: number
  id: string
  buttons: { pressed: boolean, value: number }[]
  axes: number[]
  vibrationActuator?: unknown
}

function createPad(index = 0, axes = [0, 0, 0, 0]): FakePad {
  return { connected: true, index, id: `Pad ${index}`, axes, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
}

function setButton(pad: FakePad, button: keyof typeof BUTTONS, value: number): void {
  pad.buttons[BUTTONS[button]] = { pressed: value > 0.1, value }
}

function refuse(): never {
  throw new Error('SecurityError')
}

/** The list is read again on each frame, like the one of the browser. */
function stubPads(...pads: (FakePad | null)[]): (FakePad | null)[] {
  vi.stubGlobal('navigator', { getGamepads: () => pads })
  return pads
}

describe('the first gamepad', () => {
  it('is read by default, and released when it is unplugged', () => {
    const pad = createPad(1, [1, 0, 0, -1])
    setButton(pad, 'A', 1)
    const pads = stubPads(null, pad)
    const engine = new Engine().use(gamepadPlugin())

    engine.step(0)
    expect([isPadPressed(engine, 'A'), isPadDown(engine, 'A'), getAxis(engine, 'LEFT_X'), getAxis(engine, 'RIGHT_Y')]).toEqual([true, true, 1, -1])
    engine.step(16)
    expect(isPadPressed(engine, 'A')).toBe(false)
    pads.length = 0
    engine.step(32)
    expect([isPadReleased(engine, 'A'), isPadDown(engine, 'A'), getAxis(engine, 'LEFT_X')]).toEqual([true, false, 0])
  })

  it('is replaced by the next one', () => {
    const [first, second] = [createPad(0), createPad(1)]
    setButton(first, 'A', 1)
    setButton(second, 'B', 1)
    stubPads(first, second)
    const engine = new Engine().use(gamepadPlugin())
    engine.step(0)
    expect([isPadDown(engine, 'A'), isPadDown(engine, 'B')]).toEqual([true, false])
    first.connected = false
    engine.step(16)
    expect([isPadReleased(engine, 'A'), isPadDown(engine, 'A'), isPadDown(engine, 'B')]).toEqual([true, false, true])
  })
})

it('reads each gamepad by its index', () => {
  const [first, second] = [createPad(0), createPad(1, [0, 1, 0, 0])]
  setButton(second, 'START', 1)
  stubPads(first, second)
  const engine = new Engine().use(gamepadPlugin())
  engine.step(0)
  expect([isPadPressed(engine, 'START'), isPadPressed(engine, 'START', 0), isPadPressed(engine, 'START', 1)]).toEqual([false, false, true])
  expect([getAxis(engine, 'LEFT_Y'), getAxis(engine, 'LEFT_Y', 1), getAxis(engine, 'LEFT_Y', 5)]).toEqual([0, 1, 0])
  expect(isPadDown(engine, 'START', 5)).toBe(false)
})

it('says when gamepads come and go', () => {
  const pads = stubPads()
  const engine = new Engine().use(gamepadPlugin())
  const events: string[] = []
  engine.on('gamepadConnected', pad => events.push(`+${pad.id} ${getPads(engine).length}`))
  engine.on('gamepadDisconnected', pad => events.push(`-${pad.id} ${getPads(engine).length}`))
  engine.step(0)
  pads.push(createPad(0), null, createPad(2))
  engine.step(16)
  engine.step(32)
  pads[0] = null
  engine.step(48)
  expect(events).toEqual(['+Pad 0 2', '+Pad 2 2', '-Pad 0 1'])
  expect(getPads(engine)).toEqual([{ index: 2, id: 'Pad 2' }])
})

describe('sticks and triggers', () => {
  it('have a round deadzone, from which values start at 0', () => {
    const pad = createPad(0, [0.1, 0.1, 0, 0])
    stubPads(pad)
    const engine = new Engine().use(gamepadPlugin({ deadzone: 0.2 }))
    engine.step(0)
    expect(getAxis(engine, 'LEFT_X')).toBe(0)

    // A small value on one axis counts when the stick is pushed far on the other.
    pad.axes = [0.1, 0.9, 0.6, 0]
    engine.step(16)
    expect(getAxis(engine, 'LEFT_X')).toBeGreaterThan(0.05)
    expect(getAxis(engine, 'RIGHT_X')).toBeCloseTo(0.5)

    // Some sticks reach the corners of a square.
    pad.axes = [1, 1, 0, 0]
    engine.step(32)
    expect(Math.hypot(getAxis(engine, 'LEFT_X'), getAxis(engine, 'LEFT_Y'))).toBeCloseTo(1)
  })

  it('refuses a deadzone that covers everything', () => {
    expect(() => new Engine().use(gamepadPlugin({ deadzone: 1 }))).toThrow('less than 1')
  })

  it('can be read as buttons, without flickering at the limit', () => {
    const pad = createPad(0, [0, -0.9, 0, 0])
    stubPads(pad)
    const engine = new Engine().use(gamepadPlugin({ deadzone: 0 }))
    const seen: boolean[] = []
    engine.addSystem('step', () => seen.push(isPadPressed(engine, 'LEFT_Y-')), { name: 'record' })
    engine.step(0)
    expect(isPadDown(engine, 'LEFT_Y+')).toBe(false)
    for (const [index, y] of [-0.45, -0.55, -0.45, -0.3, -0.45, -0.6].entries()) {
      pad.axes[1] = y
      engine.step((index + 1) * 16)
    }
    expect(seen).toEqual([true, false, false, false, false, false, true])
  })

  it('gives triggers as values', () => {
    const pad = createPad()
    setButton(pad, 'RT', 0.4)
    stubPads(pad)
    const engine = new Engine().use(gamepadPlugin())
    engine.step(0)
    expect([getTrigger(engine, 'RT'), getTrigger(engine, 'LT')]).toEqual([0.4, 0])
  })
})

it('gives a short press to one fixed step at 240 Hz', () => {
  const pad = createPad()
  stubPads(pad)
  const engine = new Engine().use(gamepadPlugin())
  const steps: number[] = []
  engine.addSystem('fixed-step', () => steps.push(engine.inputs.get('gamepad')!.getValue('A')), { name: 'record' })
  for (let i = 0; i <= 12; i++) {
    setButton(pad, 'A', i === 1 ? 1 : 0)
    engine.step(i * 1000 / 240)
  }
  expect(steps).toEqual([1, 0, 0])
})

it('is an input device', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const pad = createPad(0, [-1, 0, 0, 0])
  setButton(pad, 'B', 1)
  stubPads(pad)
  const engine = new Engine().use(gamepadPlugin())
  const device = engine.inputs.get('gamepad')!
  engine.step(0)
  expect(device.getActive()).toEqual(['B', 'LEFT_X-'])
  expect(['B', 'LEFT_X', 'LEFT_X-', 'LEFT_X+'].map(device.getValue)).toEqual([1, -1, 1, 0])
  expect([device.isPressed('LEFT_X-'), device.isReleased('B')]).toEqual([true, false])
  expect(warn).not.toHaveBeenCalled()
  expect([device.isDown('b'), device.isDown('b')]).toEqual([false, false])
  expect(warn).toHaveBeenCalledOnce()
})

describe('vibration', () => {
  it('uses the chosen gamepad, and survives a refusal', async () => {
    const playEffect = vi.fn(() => Promise.reject(new Error('no motor')))
    stubPads(createPad(0), { ...createPad(1), vibrationActuator: { playEffect } })
    const engine = new Engine().use(gamepadPlugin())
    vibratePad(engine)
    expect(playEffect).not.toHaveBeenCalled()
    vibratePad(engine, { pad: 1, duration: 50, strong: 0.5 })
    expect(playEffect).toHaveBeenCalledExactlyOnceWith('dual-rumble', { duration: 50, strongMagnitude: 0.5, weakMagnitude: 1 })
    await Promise.resolve()
  })
})

describe('the plugin', () => {
  it('works without gamepad support', () => {
    for (const navigator of [undefined, {}, { getGamepads: refuse }]) {
      vi.stubGlobal('navigator', navigator)
      const engine = new Engine().use(gamepadPlugin())
      engine.step(0)
      vibratePad(engine)
      expect([isPadDown(engine, 'A'), getAxis(engine, 'LEFT_X'), getPads(engine).length]).toEqual([false, 0, 0])
    }
  })

  it('leaves nothing behind when it is uninstalled', () => {
    const pad = createPad()
    setButton(pad, 'A', 1)
    stubPads(pad)
    const engine = new Engine().use(gamepadPlugin())
    engine.step(0)
    engine.uninstall('gamepad')
    engine.step(16)
    expect([engine.inputs.size, 'gamepad' in engine.context, isPadDown(engine, 'A'), getAxis(engine, 'LEFT_X')]).toEqual([0, false, false, 0])
    expect(engine.systems.some(({ name }) => name === 'gamepad')).toBe(false)
  })
})
