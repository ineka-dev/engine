import type { DebugLayer, Plugin } from '@ineka/engine'
import type { Session } from '../src/session'
import { Engine } from '@ineka/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { captureLogs, LogStore } from '../src/lib/logs'
import { createSession } from '../src/session'

let frames: Map<number, (now: number) => void>
let storage: Map<string, string>

beforeEach(() => {
  frames = new Map()
  storage = new Map()
  let nextId = 1
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', { title: 'Test game', querySelector: () => ({}) })
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) })
  vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => {
    frames.set(nextId, callback)
    return nextId++
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
})
afterEach(() => vi.unstubAllGlobals())

/** One frame of the page: the editor has its own loop. */
function drawFrame(): void {
  const callbacks = [...frames.values()]
  frames.clear()
  callbacks.forEach(callback => callback(performance.now()))
}

function open(engine: Engine, layers?: Record<string, DebugLayer>): Session {
  return createSession(engine, { open: true, layers }, new LogStore())
}

function layerPlugin(name: string, layer: DebugLayer = () => {}): Plugin {
  return {
    id: name,
    install(engine) {
      engine.debugLayers.set(name, layer)
      return () => engine.debugLayers.delete(name)
    },
  }
}

describe('debug layers', () => {
  it('follow the plugins while the editor is open', () => {
    const engine = new Engine().use(layerPlugin('Before'))
    const { layers } = open(engine)
    const getNames = (): string[] => Object.keys(layers.value)
    expect(getNames()).toEqual(['Before'])

    const layer: DebugLayer = () => {}
    engine.use(layerPlugin('After', layer))
    drawFrame()
    expect(getNames()).toEqual(['Before', 'After'])
    expect(layers.value.After).toBe(layer)

    // Another one of the same name, as when a plugin is replaced.
    engine.uninstall('After')
    engine.use(layerPlugin('After'))
    drawFrame()
    expect(layers.value.After).not.toBe(layer)

    engine.uninstall('Before')
    drawFrame()
    expect(getNames()).toEqual(['After'])
  })

  it('stay the same object when nothing changes, so that nothing renders again', () => {
    const engine = new Engine().use(layerPlugin('Wind'))
    const { layers } = open(engine)
    const { value } = layers
    drawFrame()
    drawFrame()
    expect(layers.value).toBe(value)
  })

  it('put the ones of the game over the ones of the editor and of the plugins', () => {
    const mine: DebugLayer = () => {}
    const session = open(new Engine().use(layerPlugin('Bounds')), { Bounds: mine })
    session.ownLayers.value = { Bounds: () => {}, Names: () => {} }
    expect(session.layers.value.Bounds).toBe(mine)
    expect(Object.keys(session.layers.value)).toEqual(['Bounds', 'Names'])
  })

  it('are not looked at while the editor is closed, and are there once it opens', () => {
    const engine = new Engine()
    const session = createSession(engine, {}, new LogStore())
    engine.use(layerPlugin('Wind'))
    expect(frames.size).toBe(0)
    expect(Object.keys(session.layers.value)).toEqual([])
    session.settings.isOpen = true
    expect(Object.keys(session.layers.value)).toEqual(['Wind'])
  })
})

describe('the end of a session', () => {
  it('gives the game back as it was', () => {
    const engine = new Engine()
    const system = engine.addSystem('step', () => {}, { name: 'wind' })
    const session = open(engine)
    session.setSpeed(0.25)
    session.settings.systemsOff = ['wind']
    system.enabled = false
    session.togglePause()

    session.dispose()
    expect([engine.time.scale, system.enabled, engine.isPaused, engine.systemListeners, engine.context.editor]).toEqual([1, true, false, [], undefined])
    expect(engine.hasListeners('afterStep') || engine.hasListeners('nodeCreated') || engine.hasListeners('start') || engine.hasListeners('resume')).toBe(false)
    expect(frames.size).toBe(0)

    // It is remembered all the same.
    open(engine)
    expect(engine.time.scale).toBe(0.25)
  })

  it('leaves a pause of the game itself', () => {
    const engine = new Engine()
    const session = open(engine)
    session.togglePause()
    engine.resume()
    engine.pause()
    session.dispose()
    expect(engine.isPaused).toBe(true)
  })

  it('stays the end when a command of its console has caused it', async () => {
    const engine = new Engine()
    const session = open(engine)
    engine.use({ id: 'editor', install: () => () => session.dispose() })
    session.runCode('engine.uninstall("editor")')
    session.reveal('console')
    session.settings.isOpen = false
    session.settings.isOpen = true
    engine.emit('start', undefined)
    await Promise.resolve()
    expect([engine.systemListeners, frames.size]).toEqual([[], 0])
  })
})

describe('captured logs', () => {
  it('stop, even when another tool has wrapped the console since', () => {
    vi.stubGlobal('window', new EventTarget())
    const written: unknown[] = []
    const target = { ...console, log: (value: unknown) => written.push(value) } as unknown as Console
    const logs = captureLogs(target)
    const { log } = target
    target.log = value => log(value)
    target.log('a')
    logs.stop()
    target.log('b')
    expect(written).toEqual(['a', 'b'])
    expect(logs.store.entries.value.map(({ text }) => text)).toEqual(['a'])
  })
})
