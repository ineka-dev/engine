import { createNode, destroyNode, Engine } from '@ineka/engine'
import { expect, it, vi } from 'vitest'
import { Audio, howlerPlugin, isPlaying, play, playMusic, playSound, setVolume, sound, soundLoader } from '../src'

// The real howler, in Node.js: there is no audio and no page.
it('lets the game run on a machine without audio', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const engine = new Engine().use(howlerPlugin())
  const boom = await soundLoader.load('boom.mp3')
  const nodes = [sound('a.mp3'), sound('b.mp3', { autoplay: true }), Audio({ sound: boom })].map(trait => createNode(engine, [trait]))
  for (const node of nodes) {
    expect(play(engine, node)).toBeNull()
    expect(isPlaying(engine, node)).toBe(false)
  }
  expect(playSound(engine, boom)).toBeNull()
  expect(playMusic(engine, boom)).toBeNull()
  setVolume(engine, 0.5)
  engine.step()
  nodes.forEach(node => destroyNode(engine, node))
  soundLoader.unload!(boom)
  engine.destroy()
  expect(warn).not.toHaveBeenCalled()
})
