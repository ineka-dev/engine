import type { DebugLayer, Plugin } from '@ineka/engine'
import type { Session } from '../src/session'
import { Engine } from '@ineka/engine'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LogStore } from '../src/lib/logs'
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
