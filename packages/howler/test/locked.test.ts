import { createNode, Engine } from '@ineka/engine'
import { afterEach, expect, it, vi } from 'vitest'
import { Audio, howlerPlugin, isPlaying, pause, play, playMusic, playSound, resume, setVolume, sound, soundLoader } from '../src'
import { click, createFile, installAudio, listen, starts } from './browser'

installAudio({ isLocked: true })
afterEach(() => void vi.useRealTimers())

it('starts what was asked before the first click, as it should be by then', async () => {
  const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)
  const engine = new Engine().use(howlerPlugin())
  const [theme] = await Promise.all([soundLoader.load(createFile(60)), wait(10)])
  const node = createNode(engine, [Audio({ sound: theme, volume: 0.5 })])
  const paused = createNode(engine, [Audio({ sound: theme })])
  play(engine, node)
  play(engine, paused)
  playMusic(engine, theme, { fade: 0 })
  playSound(engine, theme, { volume: 0.3 })!.stop()

  // What happens before the click must not start a sound twice, or in the wrong order.
  for (let i = 0; i < 5; i++) {
    engine.pause()
    engine.resume()
    pause(engine, node)
    resume(engine, node)
    engine.step()
  }
  pause(engine, paused)
  setVolume(engine, 0.6, 'music')
  await wait(100)
  expect(listen()).toEqual([])

  // Browsers refuse HTML5 audio at once, and howler does not try again.
  const long = createNode(engine, [sound('long.mp3', { html5: true })])
  await wait(100)
  play(engine, long)
  await wait(100)
  expect(isPlaying(engine, long)).toBe(false)

  click()
  await wait(50)
  // The ones that were paused or stopped before the click are not heard at all.
  expect(starts.map(({ volume }) => volume).sort()).toEqual([0, 0, 0.5, 0.6])
  engine.step()
  expect(listen()).toEqual([{ volume: 0.6, pan: 0, rate: 1 }, { volume: 0.5, pan: 0, rate: 1 }])
  expect([isPlaying(engine, node), isPlaying(engine, paused)]).toEqual([true, false])
  resume(engine, paused)
  expect(starts.at(-1)!.volume).toBe(1)
  pause(engine, paused)
  engine.destroy()
  await wait(50)
  expect(listen()).toEqual([])
})
