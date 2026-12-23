import type { EngineView, NodeId } from '@ineka/engine'
import { addChild, addTrait, createNode, destroyNode, Engine, removeTrait, Transform } from '@ineka/engine'
import { Howl } from 'howler'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  Audio,
  getVolume,
  howlerPlugin,
  isMuted,
  isPlaying,
  pause,
  play,
  playMusic,
  playSound,
  resume,
  setListener,
  setMuted,
  setVolume,
  sound,
  soundLoader,
  stop,
  stopMusic,
} from '../src'
import { createFile, installAudio, listen, listenHtml5, starts } from './browser'

installAudio()

let engine: Engine
let assets: Map<string, unknown>
let boom: Howl
let theme: Howl

beforeEach(async () => {
  engine = new Engine().use(howlerPlugin())
  boom = await load(createFile(1))
  theme = await load(createFile(60))
  assets = new Map<string, unknown>([['boom', boom], ['theme', theme]])
  engine.context.assets = assets as { get: (name: string) => unknown }
})

afterEach(async () => {
  engine.destroy()
  expect(listen()).toEqual([])
  boom.unload()
  theme.unload()
  await vi.advanceTimersByTimeAsync(10)
  vi.restoreAllMocks()
})

async function load(url: string): Promise<Howl> {
  const [howl] = await Promise.all([soundLoader.load(url), vi.advanceTimersByTimeAsync(10)])
  return howl
}

/** Lets some time pass, at 60 frames per second. */
async function wait(seconds: number): Promise<void> {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    await vi.advanceTimersByTimeAsync(1000 / 60)
    engine.step()
  }
}

const volumes = (): number[] => listen().map(({ volume }) => volume)
const soundId = (node: NodeId): number => engine.get(Audio).data.soundId[node]

/** A view of 800 x 600 whose center shows a world position. */
function createView(x: number, y: number, rotation = 0): EngineView {
  return {
    width: 800,
    height: 600,
    viewToWorld: (viewX: number, viewY: number) => {
      const [dx, dy] = [viewX - 400, viewY - 300]
      return { x: x + dx * Math.cos(rotation) - dy * Math.sin(rotation), y: y + dx * Math.sin(rotation) + dy * Math.cos(rotation) }
    },
  } as EngineView
}

it('plays the sound of a node, and knows when it ends', async () => {
  const node = createNode(engine, [Audio({ asset: 'boom', volume: 0.5, rate: 1.25 })])
  const id = play(engine, node)
  expect(listen()).toEqual([{ volume: 0.5, pan: 0, rate: 1.25 }])
  expect(soundId(node)).toBe(id)
  expect(isPlaying(engine, node)).toBe(true)

  await wait(0.9)
  expect(listen()).toEqual([])
  expect(soundId(node)).toBe(-1)
  expect(isPlaying(engine, node)).toBe(false)
})

it('plays nothing on a node without sound', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  expect(play(engine, createNode(engine))).toBeNull()
  expect(play(engine, createNode(engine, [Audio()]))).toBeNull()
  expect(warn).not.toHaveBeenCalled()
})

it('says once what is missing', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  assets.set('hero', { width: 32 })
  const node = createNode(engine, [Audio({ asset: 'bom' })])
  expect(play(engine, node)).toBeNull()
  expect(play(engine, node)).toBeNull()
  expect(playSound(engine, 'hero')).toBeNull()
  expect(warn.mock.calls.flat()).toEqual([expect.stringContaining('"bom" is not loaded'), expect.stringContaining('"hero" is not a sound')])
  expect(() => play(new Engine(), 0)).toThrow('howlerPlugin')
})

it('stops a sound with its node or its trait, and unloads it unless it is shared', async () => {
  const nodes = [createNode(engine, [sound(createFile(9))]), createNode(engine, [Audio({ sound: theme })])]
  const own = engine.get(Audio).data.sound[nodes[0]]!
  await wait(0.1)
  nodes.forEach(node => play(engine, node))
  await wait(0.1)
  expect(listen()).toHaveLength(2)

  destroyNode(engine, nodes[0])
  removeTrait(engine, nodes[1], Audio)
  expect(listen()).toEqual([])
  expect(own.state()).toBe('unloaded')
  expect(theme.state()).toBe('loaded')
})

it('stops a sound that was still loading', async () => {
  const node = createNode(engine, [sound(createFile(8))])
  play(engine, node)
  stop(engine, node)
  await wait(0.2)
  expect(listen()).toEqual([])
  play(engine, node)
  expect(listen()).toHaveLength(1)
})

it('lets short sounds overlap, but not the ones that loop', async () => {
  const node = createNode(engine, [Audio({ asset: 'boom' })])
  play(engine, node)
  await wait(0.5)
  play(engine, node)
  expect(listen()).toHaveLength(2)
  await wait(0.6)
  expect(listen()).toHaveLength(1)
  expect(isPlaying(engine, node)).toBe(true)
  stop(engine, node)

  engine.get(Audio).data.loop[node] = 1
  play(engine, node)
  await wait(2.5)
  play(engine, node)
  expect(listen()).toHaveLength(1)
})

it('applies changes to the playing sound, and only changes', async () => {
  const node = createNode(engine, [Audio({ asset: 'boom', loop: true })])
  play(engine, node)
  await wait(0.1)
  const spies = (['volume', 'rate', 'loop', 'stereo'] as const).map(name => vi.spyOn(boom, name))
  await wait(0.5)
  spies.forEach(spy => expect(spy).not.toHaveBeenCalled())

  const { data } = engine.get(Audio)
  data.volume[node] = 0.25
  data.rate[node] = 2
  await wait(0.1)
  expect(listen()).toEqual([{ volume: 0.25, pan: 0, rate: 2 }])
  data.loop[node] = 0
  await wait(1)
  expect(listen()).toEqual([])
  expect(soundId(node)).toBe(-1)
})

it('survives values that howler does not', async () => {
  const node = createNode(engine, [Audio({ asset: 'theme', volume: 5, rate: 0 })])
  play(engine, node)
  await wait(0.1)
  expect(volumes()).toEqual([1])
  engine.get(Audio).data.volume[node] = Number.NaN
  await wait(0.1)
  expect(volumes()).toEqual([0])
})

it('keeps the settings of a Howl made by the game', async () => {
  const howl = new Howl({ src: createFile(5, 'b'), volume: 0.5, rate: 2, loop: true })
  createNode(engine, [Audio({ sound: howl, volume: 0.5, autoplay: true })])
  await wait(4)
  expect(listen()).toEqual([{ volume: 0.25, pan: 0, rate: 2 }])
  howl.unload()
})

it('plays by itself once the sound is loaded', async () => {
  const node = createNode(engine, [Audio({ asset: 'late', autoplay: true })])
  const cancelled = createNode(engine, [Audio({ asset: 'late', autoplay: true })])
  createNode(engine, [Audio({ asset: 'late', autoplay: true }), (e, id) => stop(e, id)])
  await wait(0.1)
  expect(listen()).toEqual([])
  destroyNode(engine, cancelled)
  assets.set('late', theme)
  engine.pause()
  await wait(0.1)
  expect(listen()).toEqual([])
  engine.resume()
  await wait(0.1)
  expect(listen()).toHaveLength(1)
  stop(engine, node)
  await wait(0.1)
  expect(listen()).toEqual([])
})

it('pauses and resumes one node, without waking up the others that share its sound', async () => {
  const [a, b] = [1, 2].map(() => createNode(engine, [Audio({ asset: 'boom' })]))
  play(engine, a)
  await wait(0.5)
  pause(engine, a)
  await wait(5)
  expect(listen()).toEqual([])
  expect(isPlaying(engine, a)).toBe(false)

  play(engine, b)
  expect(isPlaying(engine, a)).toBe(false)
  await wait(1.1)
  resume(engine, a)
  await wait(0.4)
  expect(isPlaying(engine, a)).toBe(true)
  await wait(0.2)
  expect(soundId(a)).toBe(-1)
})

it('pauses with the engine, except what must go on', async () => {
  const node = createNode(engine, [Audio({ asset: 'theme', volume: 0.5 })])
  const paused = createNode(engine, [Audio({ asset: 'theme', volume: 0.4 })])
  play(engine, node)
  play(engine, paused)
  playSound(engine, 'theme', { volume: 0.3, ignorePause: true })
  await wait(0.1)
  pause(engine, paused)
  engine.pause()
  expect(volumes()).toEqual([0.3])
  // The click on a button of the pause menu.
  playSound(engine, 'boom', { volume: 0.2 })
  await wait(0.1)
  expect(volumes()).toEqual([0.3, 0.2])
  engine.resume()
  expect(volumes()).toEqual([0.5, 0.3, 0.2])
})

it('plays a sound without a node, up to its end', async () => {
  const enemy = createNode(engine, [Transform({ x: 5 })])
  const boomSound = playSound(engine, 'boom', { volume: 0.5 })!
  destroyNode(engine, enemy)
  await wait(0.5)
  boomSound.volume = 0.75
  boomSound.rate = 1.5
  await wait(0.1)
  expect(listen()).toEqual([{ volume: 0.75, pan: 0, rate: 1.5 }])
  boomSound.pause()
  expect(listen()).toEqual([])
  expect([boomSound.isPlaying, boomSound.isEnded]).toEqual([false, false])
  await wait(1)
  boomSound.resume()
  await wait(0.5)
  expect(boomSound.isEnded).toBe(true)
  boomSound.resume()
  boomSound.stop()
  expect(listen()).toEqual([])
})

it('mixes the volumes of the groups', async () => {
  setVolume(engine, 0.5)
  setVolume(engine, 0.5, 'music')
  createNode(engine, [Audio({ asset: 'theme', autoplay: true })])
  playMusic(engine, 'theme', { fade: 0 })
  await wait(0.1)
  expect(volumes()).toEqual([0.5, 0.25])
  setMuted(engine, true, 'music')
  expect(volumes()).toEqual([0.5, 0])
  setMuted(engine, true)
  expect(volumes()).toEqual([0, 0])
  setMuted(engine, false)
  setMuted(engine, false, 'music')
  setVolume(engine, 3, 'music')
  expect(volumes()).toEqual([0.5, 0.5])
  expect([getVolume(engine), getVolume(engine, 'music'), isMuted(engine)]).toEqual([0.5, 1, false])
})

it('fades in and out', async () => {
  const node = createNode(engine, [Audio({ asset: 'theme' })])
  play(engine, node, { fade: 1 })
  expect(volumes()).toEqual([0])
  await wait(0.5)
  expect(volumes()[0]).toBeCloseTo(0.5, 1)
  await wait(0.6)
  expect(volumes()).toEqual([1])

  stop(engine, node, { fade: 1 })
  expect(soundId(node)).toBe(-1)
  expect(isPlaying(engine, node)).toBe(false)
  await wait(0.5)
  expect(volumes()[0]).toBeCloseTo(0.5, 1)
  // It starts again before the end of the fade.
  play(engine, node)
  await wait(0.6)
  expect(volumes()).toEqual([1])
  play(engine, node, { fade: 1 })
  stop(engine, node, { fade: 1 })
  expect(listen()).toHaveLength(1)
  stop(engine, node)
  expect(listen()).toEqual([])
})

it('starts a sound with its values, and not with the ones of its file', async () => {
  engine.context.view = createView(0, 0)
  setVolume(engine, 0.5)
  const other = playSound(engine, 'theme', { volume: 0.8 })!
  starts.length = 0
  playSound(engine, 'boom', { volume: 0.2, rate: 2 })
  await wait(0.6)
  // The same place in howler is used again.
  playSound(engine, 'boom', { volume: 0.4, at: { x: 50, y: 0 }, range: 100 })
  playMusic(engine, 'theme', { fade: 1 })
  expect(starts).toEqual([{ volume: 0.1, pan: 0, rate: 2 }, { volume: 0.1, pan: 0.5, rate: 1 }, { volume: 0, pan: 0, rate: 1 }])
  // The file and its other sounds keep their own.
  expect([boom.volume(), boom.rate(), theme.volume()]).toEqual([1, 1, 1])
  expect(theme.volume((other as unknown as { id: number }).id)).toBe(0.4)
})

it('starts a sound that was loading with the values of now', async () => {
  const late = new Howl({ src: createFile(1, 'b'), format: 'wav' })
  const playing = playSound(engine, late, { volume: 0.2 })!
  setMuted(engine, true)
  starts.length = 0
  await wait(0.2)
  expect(starts).toEqual([{ volume: 0, pan: 0, rate: 1 }])
  setMuted(engine, false)
  playing.volume = 0.3
  await wait(0.1)
  expect(volumes()).toEqual([0.3])
  late.unload()
})

it('changes music with a crossfade, and keeps the one that already plays', async () => {
  const first = playMusic(engine, 'theme')!
  await wait(1.1)
  expect(playMusic(engine, 'theme')).toBe(first)
  expect(volumes()).toEqual([1])

  playMusic(engine, 'boom', { fade: 2 })
  await wait(1)
  expect(volumes()).toEqual([expect.closeTo(0.5, 1), expect.closeTo(0.5, 1)])
  // Back to the first one, which has not finished to fade out.
  const again = playMusic(engine, 'theme', { fade: 1 })
  expect(again).not.toBe(first)
  await wait(1.1)
  expect(volumes()).toEqual([1])
  stopMusic(engine)
  expect(playMusic(engine, 'theme')!.isPlaying).toBe(true)
  stopMusic(engine, { fade: 0 })
  await wait(1.1)
  expect(listen()).toEqual([])
})

it('places sounds around the center of the view', async () => {
  engine.context.view = createView(1000, 0)
  const parent = createNode(engine, [Transform({ x: 1000, scaleX: 2 })])
  const node = createNode(engine, [Transform({ x: 100 }), Audio({ asset: 'theme', range: 400, loop: true })])
  addChild(engine, parent, node)
  // Right from the start, although its world position is not computed yet.
  play(engine, node)
  expect(listen()).toEqual([{ volume: 0.5, pan: 0.5, rate: 1 }])

  engine.context.view = createView(1000, 0, Math.PI)
  await wait(0.1)
  expect(listen()).toEqual([{ volume: 0.5, pan: -0.5, rate: 1 }])
  engine.get(Transform).data.x[node] = 5000
  await wait(0.1)
  expect(volumes()).toEqual([0])
  engine.get(Audio).data.range[node] = 0
  await wait(0.1)
  expect(listen()).toEqual([{ volume: 1, pan: 0, rate: 1 }])
})

it('places sounds around a node, until it is destroyed', async () => {
  const ear = createNode(engine, [Transform({ x: 100 })])
  const place = { at: { x: 200, y: 0 }, range: 200 }
  playSound(engine, 'theme', place)
  // Nobody knows where the player listens from.
  expect(listen()).toEqual([{ volume: 1, pan: 0, rate: 1 }])
  setListener(engine, ear)
  await wait(0.1)
  expect(listen()).toEqual([{ volume: 0.5, pan: 0.5, rate: 1 }])
  engine.context.view = createView(200, 0)
  await wait(0.1)
  expect(volumes()).toEqual([0.5])
  destroyNode(engine, ear)
  await wait(0.1)
  expect(listen()).toEqual([{ volume: 1, pan: 0, rate: 1 }])
})

it('gives nodes with a sound to syncSpatial', () => {
  const syncSpatial = vi.fn()
  engine.uninstall('howler')
  engine.use(howlerPlugin({ syncSpatial }))
  const node = createNode(engine, [Audio({ asset: 'boom' })])
  createNode(engine, [Audio({ asset: 'nothing' })])
  engine.step()
  expect(syncSpatial.mock.calls).toEqual([[node, boom, -1]])
})

it('forgets a sound that is stopped or unloaded by someone else', async () => {
  const node = createNode(engine, [Audio({ asset: 'boom', loop: true })])
  play(engine, node)
  const other = playSound(engine, 'theme')!
  await wait(0.1)
  other.pause()
  boom.stop()
  theme.unload()
  await wait(0.1)
  expect(soundId(node)).toBe(-1)
  expect(other.isEnded).toBe(true)
  expect(playSound(engine, theme)).toBeNull()
})

it('works after the graph grows, and with recycled nodes', async () => {
  engine.destroy()
  engine = new Engine({ initialCapacity: 2 }).use(howlerPlugin())
  engine.context.assets = assets as { get: (name: string) => unknown }
  const node = createNode(engine, [Audio({ asset: 'theme' })])
  play(engine, node)
  for (let i = 0; i < 10; i++)
    createNode(engine)
  engine.get(Audio).data.volume[node] = 0.5
  await wait(0.1)
  expect(volumes()).toEqual([0.5])
  destroyNode(engine, node)
  const next = createNode(engine, [Audio({ asset: 'boom' })])
  expect(next).toBe(node)
  await wait(0.1)
  expect(listen()).toEqual([])
  expect(soundId(next)).toBe(-1)
})

it('stops everything when it is uninstalled, and can come back', async () => {
  const node = createNode(engine, [Audio({ asset: 'theme' })])
  play(engine, node)
  playMusic(engine, 'theme')
  playSound(engine, 'boom')
  engine.uninstall('howler')
  expect(listen()).toEqual([])
  expect(soundId(node)).toBe(-1)
  stop(engine, node)
  addTrait(engine, createNode(engine), Audio, { asset: 'boom', autoplay: true })
  await wait(0.1)
  expect(listen()).toEqual([])
  engine.use(howlerPlugin())
  await wait(0.1)
  expect(listen()).toHaveLength(1)
})

it('plays long files with HTML5 audio', async () => {
  const node = createNode(engine, [sound('long.mp3', { html5: true, volume: 0.5 })])
  await wait(0.1)
  play(engine, node)
  // Howler loses the volume, because it is given before the browser has started.
  await wait(0.1)
  expect(listenHtml5()).toEqual([0.5])

  engine.pause()
  engine.resume()
  engine.pause()
  await wait(0.1)
  expect(listenHtml5()).toEqual([])
  engine.resume()
  stop(engine, node)
  await wait(0.1)
  expect(listenHtml5()).toEqual([])
  expect(isPlaying(engine, node)).toBe(false)
})

it('loads sounds from any URL, and explains what fails', async () => {
  expect((await load(createFile(2, 'c').replace('audio/wav', 'application/ogg'))).state()).toBe('loaded')
  await expect(load('data:audio/wav;base64,')).rejects.toThrow('Decoding audio data failed.')
  await expect(load('data:audio/caf;base64,YQ==')).rejects.toThrow('No codec support')

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const node = createNode(engine, [sound('data:audio/wav;base64,')])
  play(engine, node)
  await wait(0.1)
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be loaded'))
  expect(soundId(node)).toBe(-1)
  expect(play(engine, node)).toBeNull()
})
