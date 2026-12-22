import type { NodeId } from '@ineka/engine'
import type { Easing } from '../src'
import { addTrait, createNode, defineTrait, destroyNode, Engine, f64, i32, nodeRef, removeTrait, Transform } from '@ineka/engine'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as tweens from '../src'
import { easeInQuad, easeOutBack, sequence, tween, tweenValue, wait } from '../src'

const Light = defineTrait({ strength: f64(0), level: i32(0), on: true, target: nodeRef() }, { name: 'Light' })

afterEach(() => vi.restoreAllMocks())

/** An engine with a clock that the test moves, in seconds. */
function setup(options?: ConstructorParameters<typeof Engine>[0]) {
  const engine = new Engine(options)
  let now = 0
  engine.step(0)
  const play = (...frames: number[]): void => {
    for (const seconds of frames) {
      now += seconds * 1000
      engine.step(now)
    }
  }
  const node = createNode(engine, [Transform(), Light()])
  const get = (key: 'x' | 'y' | 'rotation', id: NodeId = node): number => engine.get(Transform).data[key][id]
  return { engine, node, play, get }
}

describe('a tween', () => {
  it('goes from the current value to the new one, exactly', async () => {
    const { engine, node, play, get } = setup()
    engine.get(Transform).data.x[node] = 10
    const onComplete = vi.fn()
    const handle = tween(engine, node, Transform, { x: 20 }, { duration: 1, onComplete })
    play(0.25, 0.25)
    expect(get('x')).toBe(15)
    expect(handle.state).toBe('playing')
    play(0.2, 0.2)
    expect(onComplete).not.toHaveBeenCalled()
    play(0.13)
    expect(get('x')).toBe(20)
    expect(handle.state).toBe('finished')
    expect(onComplete).toHaveBeenCalledOnce()
    expect(await handle.finished).toBe(true)
    engine.get(Transform).data.x[node] = 3
    play(0.1)
    expect(get('x')).toBe(3)
  })

  it('ends on the exact value at irregular frame times, whatever the easing', () => {
    const { engine, node, play } = setup()
    const { strength } = engine.get(Light).data
    const bad: Easing = t => t * 0.9
    for (const ease of [undefined, easeInQuad, easeOutBack, bad]) {
      strength[node] = 0.1
      const handle = tween(engine, node, Light, { strength: 0.7 }, { duration: 0.9, ease })
      while (handle.state === 'playing')
        play(0.001 + Math.random() * 0.1)
      expect(strength[node]).toBe(0.7)
    }
  })

  it('takes one second in 60 frames of 1/60 s', () => {
    const { engine, node, play } = setup()
    const handle = tween(engine, node, Transform, { x: 1 }, { duration: 1 })
    play(...Array.from<number>({ length: 59 }).fill(1 / 60))
    expect(handle.state).toBe('playing')
    play(1 / 60)
    expect(handle.state).toBe('finished')
  })

  it('follows pause and the time scale', () => {
    const { engine, node, play, get } = setup()
    tween(engine, node, Transform, { x: 100 }, { duration: 1 })
    engine.time.scale = 0.5
    play(0.2)
    expect(get('x')).toBeCloseTo(10)
    engine.pause()
    play(0.2, 0.2)
    expect(get('x')).toBeCloseTo(10)
    engine.stepOnce()
    play(0.2)
    expect(get('x')).toBeCloseTo(10 + 100 / 60)
    engine.resume()
    engine.time.scale = 1
    play(0.1)
    expect(get('x')).toBeCloseTo(20 + 100 / 60)
  })

  it('reads its start values after the delay, and keeps the rest of the frame', () => {
    const { engine, node, play, get } = setup()
    tween(engine, node, Transform, { x: 100 }, { duration: 1, delay: 0.3 })
    play(0.2)
    engine.get(Transform).data.x[node] = 50
    play(0.2)
    expect(get('x')).toBeCloseTo(55)
  })

  it('does not count the frame it was started in, whatever the order of the systems', () => {
    for (const phase of ['input', 'step', 'render'] as const) {
      const { engine, node, play, get } = setup()
      wait(engine, 0)
      let isStarted = false
      engine.addSystem(phase, () => {
        if (!isStarted)
          tween(engine, node, Transform, { x: 100 }, { duration: 1 })
        isStarted = true
      }, { name: 'start', before: 'tween' })
      play(0.2)
      expect(get('x')).toBe(0)
      play(0.2)
      expect(get('x')).toBeCloseTo(20)
    }
  })

  it('repeats without drift, with yoyo', () => {
    const { engine, node, play, get } = setup()
    const handle = tween(engine, node, Transform, { x: 10 }, { duration: 0.1, repeat: 2 })
    play(0.12)
    expect(get('x')).toBeCloseTo(2)
    play(0.13)
    expect(get('x')).toBeCloseTo(5)
    play(0.2)
    expect(get('x')).toBe(10)
    expect(handle.state).toBe('finished')

    engine.get(Transform).data.x[node] = 1
    tween(engine, node, Transform, { x: 11 }, { duration: 0.1, repeat: 3, yoyo: true })
    play(0.13)
    expect(get('x')).toBeCloseTo(8)
    play(0.1)
    expect(get('x')).toBeCloseTo(4)
    play(0.25)
    expect(get('x')).toBe(1)
  })

  it('repeats forever with a stable period', () => {
    const { engine, node, play, get } = setup()
    const handle = tween(engine, node, Transform, { x: 1 }, { duration: 0.1, repeat: Infinity, yoyo: true })
    for (let i = 0; i < 20000; i++)
      play(0.01)
    play(0.05)
    expect(get('x')).toBeCloseTo(0.5, 4)
    handle.finish()
    expect(get('x')).toBe(1)
  })

  it('accepts only number fields', () => {
    const { engine, node } = setup()
    // @ts-expect-error: a boolean
    expect(() => tween(engine, node, Light, { on: 1 }, { duration: 1 })).toThrow('Light.on is not a number field')
    // @ts-expect-error: not a field
    expect(() => tween(engine, node, Light, { nope: 1 }, { duration: 1 })).toThrow('Light.nope is not a number field')
    expect(() => tween(engine, node, Light, { target: 1 }, { duration: 1 })).toThrow('Light.target is not a number field')
    expect(() => tween(engine, node, Light, { level: Number.NaN }, { duration: 1 })).toThrow('Light.level must be a number')
    expect(() => tween(engine, node, Light, { level: 1 }, { duration: -1 })).toThrow('duration must be')
    removeTrait(engine, node, Light)
    expect(() => tween(engine, node, Light, { level: 1 }, { duration: 1 })).toThrow('does not have the trait Light')
  })

  it('survives the growth of the graph', () => {
    const { engine, node, play, get } = setup({ initialCapacity: 4 })
    tween(engine, node, Transform, { x: 10 }, { duration: 0.2 })
    play(0.1)
    for (let i = 0; i < 20; i++)
      createNode(engine, [Transform()])
    play(0.1)
    expect(get('x')).toBe(10)
  })
})

describe('the handle', () => {
  it('pauses, resumes, stops and finishes', async () => {
    const { engine, node, play, get } = setup()
    const onComplete = vi.fn()
    const first = tween(engine, node, Transform, { x: 10 }, { duration: 1, onComplete })
    play(0.1)
    first.pause()
    play(0.2)
    expect([first.state, get('x')]).toEqual(['paused', 1])
    first.resume()
    play(0.1)
    expect(get('x')).toBeCloseTo(2)
    first.stop()
    play(0.1)
    expect(get('x')).toBeCloseTo(2)
    expect(await first.finished).toBe(false)
    expect(onComplete).not.toHaveBeenCalled()

    const second = tween(engine, node, Transform, { x: 10 }, { duration: 1, delay: 5, onComplete })
    const { finished } = second
    second.finish()
    expect(get('x')).toBe(10)
    expect(await finished).toBe(true)
    second.finish()
    second.stop()
    expect(second.state).toBe('finished')
    expect(onComplete).toHaveBeenCalledOnce()
  })

  it('settles when the engine is destroyed, and after', async () => {
    const { engine, node } = setup()
    const handles = [tween(engine, node, Transform, { x: 1 }, { duration: 1 }), wait(engine, 1), sequence(engine, [() => wait(engine, 1)])]
    const results = Promise.all(handles.map(({ finished }) => finished))
    engine.destroy()
    expect(await results).toEqual([false, false, false])
    expect(await wait(engine, 1).finished).toBe(false)
  })

  it('stops with the plugin, which comes back when it is needed', () => {
    const { engine, node, play, get } = setup()
    const count = engine.systems.length
    const handle = tween(engine, node, Transform, { x: 1 }, { duration: 1 })
    engine.uninstall('tween')
    expect(handle.state).toBe('stopped')
    expect(engine.systems.length).toBe(count)
    tween(engine, node, Transform, { x: 10 }, { duration: 0.1 })
    play(0.1)
    expect(get('x')).toBe(10)
  })
})

describe('nodes that go away', () => {
  it('never moves the next node with the same ID', async () => {
    const { engine, node, play, get } = setup()
    const handle = tween(engine, node, Transform, { x: 100 }, { duration: 1 })
    const delayed = tween(engine, node, Transform, { y: 100 }, { duration: 1, delay: 0.2 })
    play(0.1)
    destroyNode(engine, node)
    const next = createNode(engine, [Transform()])
    expect(next).toBe(node)
    expect(await handle.finished).toBe(false)
    expect(await delayed.finished).toBe(false)
    play(0.25)
    expect([get('x'), get('y')]).toEqual([0, 0])
  })

  it('stops when the trait is removed, even when it comes back at once', () => {
    const { engine, node, play, get } = setup()
    const handle = tween(engine, node, Transform, { x: 100 }, { duration: 1 })
    const other = tween(engine, node, Light, { strength: 1 }, { duration: 1 })
    removeTrait(engine, node, Transform)
    addTrait(engine, node, Transform)
    play(0.1)
    expect([handle.state, other.state, get('x')]).toEqual(['stopped', 'playing', 0])
  })

  it('still stops tweens after the plugin that started the first one is removed', () => {
    const { engine, node, play, get } = setup()
    engine.use({ id: 'level', install: () => void tween(engine, node, Transform, { x: 1 }, { duration: 0.1 }) })
    engine.uninstall('level')
    const handle = tween(engine, node, Transform, { x: 10 }, { duration: 0.2 })
    play(0.1)
    expect(get('x')).toBe(5)
    removeTrait(engine, node, Transform)
    expect(handle.state).toBe('stopped')
  })

  it('is over at once on a node that is already gone', () => {
    const { engine, node } = setup()
    destroyNode(engine, node)
    const step = vi.fn()
    expect(tween(engine, node, Transform, { x: 1 }, { duration: 1 }).state).toBe('stopped')
    expect(tweenValue(engine, 0, 1, step, { duration: 1, node }).state).toBe('stopped')
    expect(sequence(engine, [step], { node }).state).toBe('stopped')
    expect(step).not.toHaveBeenCalled()
  })
})

describe('two tweens on the same field', () => {
  it('leaves the field to the last one, and keeps the other fields', () => {
    const { engine, node, play, get } = setup()
    const first = tween(engine, node, Transform, { x: 100, y: 100 }, { duration: 1 })
    play(0.1)
    tween(engine, node, Transform, { x: 0 }, { duration: 0.1 })
    play(0.1, 0.1)
    expect(get('x')).toBe(0)
    expect(get('y')).toBeCloseTo(30)
    const third = tween(engine, node, Transform, { y: 0 }, { duration: 1, delay: 0.1 })
    play(0.05)
    expect(first.state).toBe('playing')
    play(0.1)
    expect([first.state, third.state]).toEqual(['stopped', 'playing'])
  })
})

describe('tweenValue and wait', () => {
  it('give the values and the time', () => {
    const { engine, node, play } = setup()
    const values: number[] = []
    const onComplete = vi.fn()
    tweenValue(engine, 1, 3, value => values.push(value), { duration: 0.2 })
    tweenValue(engine, 0, 1, onComplete, { duration: 0.2, node })
    wait(engine, 0.15, { onComplete })
    destroyNode(engine, node)
    play(0.1, 0.1)
    expect(values).toEqual([2, 3])
    expect(onComplete).toHaveBeenCalledOnce()
  })
})

describe('sequence', () => {
  it('plays steps one after the other without losing time', () => {
    const { engine, node, play, get } = setup()
    const calls: string[] = []
    const handle = sequence(engine, [
      () => tween(engine, node, Transform, { x: 10 }, { duration: 0.1 }),
      () => void calls.push('between'),
      () => wait(engine, 0.05),
      () => [
        tween(engine, node, Transform, { x: 0 }, { duration: 0.1 }),
        tween(engine, node, Transform, { y: 10 }, { duration: 0.2 }),
      ],
      () => tween(engine, node, Transform, { x: 100 }, { duration: 0.1 }),
    ], { onComplete: () => calls.push('end') })
    play(0.05)
    expect(get('x')).toBe(5)
    play(0.12)
    expect(calls).toEqual(['between'])
    expect([get('x'), get('y')]).toEqual([8, 1].map(value => expect.closeTo(value)))
    play(0.23)
    expect([get('x'), get('y')]).toEqual([50, 10].map(value => expect.closeTo(value, 4)))
    play(0.1)
    expect([get('x'), handle.state]).toEqual([100, 'finished'])
    expect(calls).toEqual(['between', 'end'])
  })

  it('repeats, also when its steps take no time', () => {
    const { engine, node, play, get } = setup()
    const step = vi.fn()
    sequence(engine, [step], { repeat: Infinity })
    const patrol = sequence(engine, [
      () => tween(engine, node, Transform, { x: 10 }, { duration: 0.1 }),
      () => tween(engine, node, Transform, { x: 0 }, { duration: 0.1 }),
    ], { repeat: Infinity })
    for (let i = 0; i < 101; i++)
      play(0.05)
    expect(get('x')).toBeCloseTo(5, 3)
    expect(step.mock.calls.length).toBeLessThan(110)

    // A newer tween takes over: the patrol does not come back.
    tween(engine, node, Transform, { x: 50 }, { duration: 0.1 })
    play(0.1, 0.1)
    expect([get('x'), patrol.state]).toEqual([50, 'stopped'])
  })

  it('stops with a node, and with a tween of its current step', () => {
    const { engine, node, play } = setup()
    const step = vi.fn()
    const bound = sequence(engine, [() => wait(engine, 0.1), step], { node })
    const broken = sequence(engine, [() => tween(engine, node, Transform, { x: 1 }, { duration: 1 }), step])
    destroyNode(engine, node)
    createNode(engine, [Transform()])
    play(0.2)
    expect([bound.state, broken.state]).toEqual(['stopped', 'stopped'])
    expect(step).not.toHaveBeenCalled()
  })

  it('can be paused, stopped, finished and nested', () => {
    const { engine, node, play, get } = setup()
    const start = () => sequence(engine, [
      () => tween(engine, node, Transform, { x: 10 }, { duration: 0.1 }),
      () => sequence(engine, [() => tween(engine, node, Transform, { y: 10 }, { duration: 0.1 })]),
    ])
    const first = start()
    first.pause()
    play(0.2)
    expect(get('x')).toBe(0)
    first.resume()
    play(0.15)
    expect([get('x'), get('y')]).toEqual([10, 5])
    first.stop()
    play(0.1)
    expect(get('y')).toBe(5)
    const second = start()
    second.finish()
    expect([get('y'), second.state]).toEqual([10, 'finished'])
  })

  it('is finished when its last step destroys its node', async () => {
    const { engine, node, play } = setup()
    const last = vi.fn()
    const handle = sequence(engine, [() => wait(engine, 0.1), () => destroyNode(engine, node)], { node })
    const broken = sequence(engine, [() => wait(engine, 0.1), () => destroyNode(engine, node), last], { node })
    play(0.1)
    expect([handle.state, broken.state]).toEqual(['finished', 'stopped'])
    expect(await handle.finished).toBe(true)

    const other = createNode(engine, [Transform()])
    const early = sequence(engine, [() => wait(engine, 0.1), () => destroyNode(engine, other), last], { node: other })
    play(0.1, 0.1)
    expect(early.state).toBe('stopped')
    expect(last).not.toHaveBeenCalled()
  })

  it('can be stopped by its own steps', () => {
    const { engine, node, play, get } = setup()
    const last = vi.fn()
    const handle = sequence(engine, [
      () => wait(engine, 0.1),
      () => {
        handle.stop()
        return tween(engine, node, Transform, { x: 10 }, { duration: 0.1 })
      },
      last,
    ])
    play(0.1, 0.1)
    expect([get('x'), handle.state]).toEqual([0, 'stopped'])
    expect(last).not.toHaveBeenCalled()
  })
})

it('keeps the other tweens going when a callback fails', () => {
  const { engine, node, play, get } = setup()
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const broken = tween(engine, node, Transform, { y: 10 }, {
    duration: 1,
    onUpdate: () => { throw new Error('oops') },
  })
  tween(engine, node, Transform, { x: 10 }, { duration: 0.2 })
  play(0.1, 0.1)
  expect([get('x'), broken.state]).toEqual([10, 'stopped'])
  expect(error).toHaveBeenCalledOnce()
  expect(String(error.mock.calls[0][0])).toContain('system tween: oops')
})

it('lets callbacks start, stop and destroy anything', () => {
  const { engine, node, play, get } = setup()
  const other = createNode(engine, [Transform()])
  tween(engine, node, Transform, { x: 1 }, {
    duration: 0.1,
    onComplete: () => {
      destroyNode(engine, other)
      tween(engine, node, Transform, { x: 2 }, { duration: 0.1 })
    },
  })
  const second = tween(engine, other, Transform, { x: 1 }, { duration: 1 })
  play(0.1)
  expect([get('x'), second.state]).toEqual([1, 'stopped'])
  play(0.1)
  expect(get('x')).toBe(2)
})

it('has easings that go from 0 to 1', () => {
  const easings = Object.entries(tweens).filter(([name]) => name.startsWith('ease') || name === 'linear') as [string, Easing][]
  expect(easings).toHaveLength(22)
  for (const [name, ease] of easings) {
    expect(ease(0), name).toBeCloseTo(0, 2)
    expect(ease(1), name).toBeCloseTo(1, 2)
    if (name.includes('InOut'))
      expect(ease(0.5), name).toBeCloseTo(0.5)
  }
})
