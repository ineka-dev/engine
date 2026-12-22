import type { KeyName } from '../src'
import { Engine } from '@ineka/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isKeyDown, isKeyPressed, isKeyReleased, keyboardPlugin, KEYS } from '../src'

beforeEach(() => void vi.stubGlobal('window', new EventTarget()))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function send(type: string, code?: string, props: Record<string, unknown> = {}): Event {
  const { target, ...rest } = props
  const event = Object.assign(new Event(type, { cancelable: true }), { code }, rest)
  if (target)
    event.composedPath = () => [target as EventTarget, window]
  window.dispatchEvent(event)
  return event
}

/** What a phase sees of a key on each of its runs. */
function record(engine: Engine, phase: 'step' | 'fixed-step', key: KeyName): string[] {
  const seen: string[] = []
  engine.addSystem(phase, () => seen.push([
    isKeyPressed(engine, key) && 'pressed',
    isKeyDown(engine, key) && 'down',
    isKeyReleased(engine, key) && 'released',
  ].filter(Boolean).join(' ')), { name: `record ${phase}` })
  return seen
}

describe('keys', () => {
  it('follows the keys, ignores repeats, and releases everything on blur', () => {
    const engine = new Engine().use(keyboardPlugin())
    const frames = record(engine, 'step', 'A')
    send('keydown', 'KeyA')
    engine.step(0)
    send('keydown', 'KeyA', { repeat: true })
    engine.step(16)
    send('blur')
    engine.step(32)
    send('keydown', 'KeyA', { repeat: true })
    engine.step(48)
    expect(frames).toEqual(['pressed down', 'down', 'released', ''])
  })

  it.each([30, 60, 240])('sees a tap shorter than a frame once in each phase at %i Hz', (rate) => {
    const engine = new Engine().use(keyboardPlugin())
    const frames = record(engine, 'step', 'SPACE')
    const steps = record(engine, 'fixed-step', 'SPACE')
    engine.step(0)
    send('keydown', 'Space')
    send('keyup', 'Space')
    for (let i = 1; i <= rate / 4; i++)
      engine.step(i * 1000 / rate)
    expect(frames.filter(Boolean)).toEqual(['pressed down released'])
    expect(steps.filter(Boolean)).toEqual(['pressed down released'])
  })

  it('names the whole keyboard by position', () => {
    expect([KEYS.W, KEYS[0], KEYS.F12, KEYS.NUMPAD_7, KEYS.SLASH, KEYS.CONTROL_RIGHT])
      .toEqual(['KeyW', 'Digit0', 'F12', 'Numpad7', 'Slash', 'ControlRight'])
    const codes = Object.values(KEYS)
    expect(new Set(codes).size).toBe(codes.length)
    // @ts-expect-error A key that does not exist is a type error.
    expect(KEYS.WW).toBeUndefined()
  })

  it('ignores events without a code', () => {
    const engine = new Engine().use(keyboardPlugin())
    send('keydown', '')
    send('keydown')
    engine.step(0)
    expect(engine.inputs.get('keyboard')!.getActive()).toEqual([])
  })
})

describe('modifiers', () => {
  it('knows each side and either side', () => {
    const engine = new Engine().use(keyboardPlugin())
    send('keydown', 'ShiftLeft', { shiftKey: true })
    send('keydown', 'ShiftRight', { shiftKey: true })
    engine.step(0)
    expect([isKeyDown(engine, 'SHIFT'), isKeyDown(engine, 'SHIFT_RIGHT')]).toEqual([true, true])
    send('keyup', 'ShiftRight', { shiftKey: true })
    engine.step(16)
    expect([isKeyDown(engine, 'SHIFT'), isKeyDown(engine, 'SHIFT_RIGHT')]).toEqual([true, false])
    send('keyup', 'ShiftLeft', { shiftKey: false })
    engine.step(32)
    expect([isKeyDown(engine, 'SHIFT'), isKeyReleased(engine, 'SHIFT')]).toEqual([false, true])
  })

  it('releases a Shift key whose release was not sent', () => {
    const engine = new Engine().use(keyboardPlugin())
    send('keydown', 'ShiftLeft', { shiftKey: true })
    send('keydown', 'ShiftRight', { shiftKey: true })
    send('keyup', 'ShiftRight', { shiftKey: false })
    engine.step(0)
    engine.step(16)
    expect([isKeyDown(engine, 'SHIFT'), isKeyDown(engine, 'SHIFT_LEFT')]).toEqual([false, false])
  })

  it('releases the keys that macOS forgets while Cmd is held', () => {
    const engine = new Engine().use(keyboardPlugin())
    send('keydown', 'MetaLeft')
    send('keydown', 'KeyC')
    send('keyup', 'MetaLeft')
    engine.step(0)
    engine.step(16)
    expect([isKeyDown(engine, 'C'), isKeyDown(engine, 'META')]).toEqual([false, false])
  })
})

describe('the page', () => {
  it.each([{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true }])('ignores what is typed in %o', (target) => {
    const engine = new Engine().use(keyboardPlugin({ preventDefault: true }))
    const event = send('keydown', 'Space', { target })
    engine.step(0)
    expect([isKeyDown(engine, 'SPACE'), event.defaultPrevented]).toEqual([false, false])
  })

  it('still releases a key when a field has taken the focus', () => {
    const engine = new Engine().use(keyboardPlugin())
    send('keydown', 'KeyA')
    engine.step(0)
    send('keyup', 'KeyA', { target: { tagName: 'INPUT' } })
    engine.step(16)
    expect(isKeyDown(engine, 'A')).toBe(false)
  })

  it('stops the page from scrolling only when asked', () => {
    const engine = new Engine().use(keyboardPlugin())
    expect(send('keydown', 'Space').defaultPrevented).toBe(false)
    engine.uninstall('keyboard')

    engine.use(keyboardPlugin({ preventDefault: true }))
    expect(send('keydown', 'ArrowUp').defaultPrevented).toBe(true)
    expect(send('keydown', 'ArrowUp', { repeat: true }).defaultPrevented).toBe(true)
    expect(send('keydown', 'ArrowLeft', { altKey: true }).defaultPrevented).toBe(false)
    expect(send('keydown', 'Tab').defaultPrevented).toBe(false)
    engine.uninstall('keyboard')

    engine.use(keyboardPlugin({ preventDefault: ['TAB'] }))
    expect([send('keydown', 'Tab').defaultPrevented, send('keydown', 'Space').defaultPrevented]).toEqual([true, false])
  })
})

describe('the plugin', () => {
  it('is an input device', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const engine = new Engine().use(keyboardPlugin())
    const device = engine.inputs.get('keyboard')!
    send('keydown', 'ShiftLeft', { shiftKey: true })
    engine.step(0)
    expect([device.isDown('Shift'), device.isPressed('ShiftLeft'), device.isReleased('ShiftLeft'), device.getValue('Shift'), device.getValue('KeyA')])
      .toEqual([true, true, false, 1, 0])
    expect(device.getActive()).toEqual(['ShiftLeft'])
    expect(warn).not.toHaveBeenCalled()
    device.isDown('SPACE')
    device.isDown('SPACE')
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('use "Space"'))
  })

  it('leaves nothing behind when it is uninstalled', () => {
    const engine = new Engine().use(keyboardPlugin({ preventDefault: true }))
    send('keydown', 'KeyA')
    engine.step(0)
    engine.uninstall('keyboard')
    expect(send('keydown', 'Space').defaultPrevented).toBe(false)
    expect([engine.inputs.size, 'keyboard' in engine.context, isKeyDown(engine, 'A')]).toEqual([0, false, false])

    engine.use(keyboardPlugin())
    engine.step(16)
    expect(isKeyDown(engine, 'A')).toBe(false)
    engine.destroy()
    expect(engine.inputs.size).toBe(0)
  })

  it('does not keep the presses of a pause for later', () => {
    const engine = new Engine().use(keyboardPlugin())
    const steps = record(engine, 'fixed-step', 'SPACE')
    engine.step(0)
    engine.pause()
    send('keydown', 'Space')
    engine.step(20)
    send('keyup', 'Space')
    engine.step(40)
    engine.step(50)
    engine.resume()
    engine.step(70)
    expect(steps).toEqual([''])
  })

  it('does nothing outside of a browser, and answers no without the plugin', () => {
    vi.unstubAllGlobals()
    expect(isKeyDown(new Engine().use(keyboardPlugin()), 'A')).toBe(false)
    expect(isKeyDown(new Engine(), 'A')).toBe(false)
  })
})
