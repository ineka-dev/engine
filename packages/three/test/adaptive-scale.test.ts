import type { AdaptiveScaleOptions } from '../src'
import type { Computer, Run } from './computer'
import { Engine } from '@ineka/engine'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdaptiveScale, threePlugin } from '../src'
import { play } from './computer'

const FULL = { scale: 1, addFrame: () => false, addGraphicsTime: () => {} } as unknown as AdaptiveScale

/** Five minutes, with and without another scale. */
function compare(computer: Computer, options?: AdaptiveScaleOptions): Run & { last: number, framerateBefore: number } {
  const run = play(new AdaptiveScale(options), 300, computer)
  return { ...run, last: run.changes.at(-1)?.[1] ?? 1, framerateBefore: play(FULL, 300, computer).framerate(60, 300) }
}

/** The part of the time with a scale. */
function share({ changes }: Run, isIt: (scale: number) => boolean, seconds = 300): number {
  let [total, last, scale] = [0, 0, 1]
  for (const [time, next] of [...changes, [seconds, 1]]) {
    total += isIt(scale) ? time - last : 0;
    [last, scale] = [time, next]
  }
  return total / seconds
}

describe.each([['tells', true], ['does not tell', false]])('a browser that %s how long the graphics card works', (_, tells) => {
  it('leaves a computer alone when it is fast enough', () => {
    expect(compare({ tells, fixed: 2, pixels: 2 }).changes).toEqual([])
    // It fills most of the frame.
    expect(compare({ tells, fixed: 5, pixels: 9 }).changes).toEqual([])
    // The screen could show 120, but 60 is enough.
    expect(compare({ tells, screen: 120, fixed: 5, pixels: 7 }).changes).toEqual([])
  })

  it('finds the largest picture that a slow computer can draw, and stays there', () => {
    const run = compare({ tells, fixed: 8, pixels: 22 })
    expect(run.framerateBefore).toBeLessThan(35)
    expect(run.changes[0][0]).toBeLessThan(5)
    expect(run.framerate(60, 300)).toBeGreaterThan(59)
    expect(run.last).toBe(0.6)

    const other = compare({ tells, fixed: 1, pixels: 24 })
    expect(other.framerate(60, 300)).toBeGreaterThan(59)
    // 1 + 24 * 0.77 * 0.77 = 15.4 ms fit in a frame, and the next size does not.
    expect(share(other, scale => scale === 0.77)).toBeGreaterThan(0.8)
    for (const { changes } of [run, other]) {
      // Each try that fails makes it wait longer for the next one.
      const later = changes.filter(([time]) => time > 100)
      expect(later.length).toBeLessThanOrEqual(4)
    }
  })

  it('does what it can for a computer that is far too slow', () => {
    const run = compare({ tells, fixed: 30, pixels: 30 })
    expect(run.changes.map(([, scale]) => scale)).toEqual([0.6])
    expect(run.framerate(60, 300)).toBeGreaterThan(run.framerateBefore * 1.4)
  })

  it('follows a computer that gets hot, and a game that gets calm', () => {
    const heat = (seconds: number): number => 1 + Math.min(1, seconds / 60)
    const hot = compare({ tells, fixed: seconds => 5 * heat(seconds), pixels: seconds => 9 * heat(seconds) })
    expect(hot.framerateBefore).toBeLessThan(40)
    expect(hot.framerate(60, 300)).toBeGreaterThan(59)

    const calm = compare({ tells, fixed: seconds => seconds < 60 ? 9 : 3, pixels: seconds => seconds < 60 ? 14 : 5 })
    expect(calm.changes.some(([time, scale]) => time < 60 && scale < 0.8)).toBe(true)
    expect(calm.last).toBe(1)
  })

  it('does not make the picture smaller for a slow script', () => {
    for (const pixels of [6, 9]) {
      const run = compare({ tells, script: 25, fixed: 5, pixels })
      expect(run.framerate(60, 300)).toBe(run.framerateBefore)
      // It tries once in a while, for about a second.
      expect(share(run, scale => scale < 1)).toBeLessThan(0.02)
      expect(run.last).toBe(1)
    }
    // Once the script is fast, it is the card that is late.
    const run = compare({ tells, script: seconds => seconds < 60 ? 25 : 4, fixed: 7, pixels: 12 })
    expect(run.framerate(70, 300)).toBeGreaterThan(59)
  })

  it('does not follow each blast', () => {
    const run = compare({ tells, fixed: 5, pixels: seconds => seconds % 20 < 0.5 ? 30 : 6 })
    expect(run.changes).toEqual([])
  })

  it('reaches another aim, but not more than the screen can show', () => {
    const fast = compare({ tells, screen: 120, fixed: 4, pixels: 8 }, { framerate: 120 })
    expect(fast.framerateBefore).toBeLessThan(90)
    expect(fast.framerate(60, 300)).toBeGreaterThan(108)

    const slow = compare({ tells, screen: 60, fixed: 2, pixels: 2 }, { framerate: 120 })
    expect(share(slow, scale => scale === 1)).toBeGreaterThan(0.98)

    const cinema = compare({ tells, fixed: 14, pixels: 26 }, { framerate: 30 })
    expect(cinema.framerate(60, 300)).toBeGreaterThan(29)
    expect(share(cinema, scale => scale >= 0.88)).toBeGreaterThan(0.85)
  })
})

describe('the adaptive scale', () => {
  it('stays between the least and 1, and says when it changes', () => {
    const scale = new AdaptiveScale({ least: 0.5 })
    let changes = 0
    for (let i = 0; i < 2000; i++) {
      const before = scale.scale
      expect(scale.addFrame(50)).toBe(before !== scale.scale)
      changes += Number(before !== scale.scale)
      scale.addGraphicsTime(50)
    }
    expect([scale.scale, changes]).toEqual([0.5, 1])
    scale.reset()
    expect(scale.scale).toBe(1)
  })

  it('refuses options that mean nothing', () => {
    expect(() => new AdaptiveScale({ least: 0 })).toThrow('The smallest scale')
    expect(() => new AdaptiveScale({ least: 1.5 })).toThrow('The smallest scale')
    expect(() => new AdaptiveScale({ framerate: 0 })).toThrow('The framerate')
    const fixed = new AdaptiveScale({ least: 1 })
    expect(play(fixed, 20, { fixed: 40 }).changes).toEqual([])
  })

  it('ignores a page that was hidden, but not a game that is always that slow', () => {
    const scale = new AdaptiveScale()
    for (let i = 0; i < 3000; i++)
      expect(scale.addFrame(i % 100 === 0 ? 5000 : 16.7)).toBe(false)
    let seconds = 0
    while (!scale.addFrame(600))
      seconds += 0.6
    expect(seconds).toBeLessThan(20)
  })
})

describe('the adaptive option', () => {
  afterEach(() => vi.unstubAllGlobals())

  function createRenderer() {
    const size = new THREE.Vector2()
    let ratio = 1
    return {
      domElement: {} as HTMLCanvasElement,
      render: () => {},
      getSize: (target: THREE.Vector2) => target.copy(size),
      setSize: vi.fn((x: number, y: number) => void size.set(x, y)),
      getPixelRatio: () => ratio,
      setPixelRatio: vi.fn((value: number) => void (ratio = value)),
    }
  }

  it('changes the pixels of the canvas, and not its size on the page', () => {
    const page = { innerWidth: 800, innerHeight: 600, devicePixelRatio: 3, addEventListener: () => {} }
    vi.stubGlobal('window', page)
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const renderer = createRenderer()
    const onResize = vi.fn()
    const engine = new Engine().use(threePlugin({ renderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), fitTo: page as unknown as Window, adaptive: new AdaptiveScale({ least: 0.5 }), onResize }))
    expect(engine.graphicsListeners.map(({ passes }) => passes)).toEqual([false])
    engine.run()
    let now = 0
    /** The time of a frame follows the pixels. */
    const run = (seconds: number, atFullSize: number): void => {
      for (let time = 0; time < seconds * 1000;) {
        const interval = Math.max(16, atFullSize * engine.context.three!.adaptive!.scale ** 2)
        time += interval
        frames.shift()!(now += interval)
      }
    }
    run(1, 16)
    expect(renderer.getPixelRatio()).toBe(2)
    run(8, 40)
    expect(engine.context.three!.adaptive!.scale).toBe(0.5)
    expect(onResize.mock.calls).toEqual([[{ width: 800, height: 600, pixelRatio: 2 }], [{ width: 800, height: 600, pixelRatio: 1 }]])
    // Once for the first size, and once for the change: not on each frame.
    expect([renderer.setSize.mock.calls.length, renderer.setPixelRatio.mock.calls.length]).toEqual([1, 2])
    engine.context.three!.maxPixelRatio = 1
    run(0.1, 40)
    expect(renderer.getPixelRatio()).toBe(0.5)

    engine.uninstall('three')
    expect(engine.graphicsListeners).toEqual([])
    expect(engine.hasListeners('afterStep')).toBe(false)
    engine.destroy()
  })

  it('is off by default, and says that it needs a canvas that follows the page', () => {
    const options = { renderer: createRenderer(), scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }
    const engine = new Engine().use(threePlugin(options))
    expect(engine.context.three!.adaptive).toBeNull()
    expect(engine.graphicsListeners).toEqual([])
    expect(() => threePlugin({ ...options, adaptive: new AdaptiveScale() })).toThrow('set fitTo too')
  })
})
