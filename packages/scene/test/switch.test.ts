import { addChild, createNode, Engine, Transform } from '@ineka/engine'
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { defineScene, getPendingScene, getScene, restartScene, switchScene } from '../src'

afterEach(() => vi.restoreAllMocks())

function setup() {
  const engine = new Engine()
  const log: string[] = []
  const systems = engine.systems.length
  const menu = defineScene({
    name: 'menu',
    enter: (engine) => {
      log.push('enter menu')
      addChild(engine, engine.rootNode, createNode(engine, [Transform()]))
      engine.addSystem('step', () => log.push('menu system'), { name: 'menu' })
      engine.on('nodeDestroyed', () => log.push('menu event'))
      engine.get(Transform).onRemove(() => log.push('menu hook'))
      return () => log.push(`exit menu with ${engine.graph.activeNodeCount} nodes`)
    },
  })
  const level = defineScene({
    name: 'level',
    enter: (engine, data: { number: number }) => {
      log.push(`enter level ${data.number}`)
      createNode(engine)
    },
  })
  return { engine, log, menu, level, systems }
}

describe('switchScene', () => {
  it('removes all that belongs to the previous scene, and nothing else', async () => {
    const { engine, log, menu, level, systems } = setup()
    const player = createNode(engine, [Transform()])
    expect(getScene(engine)).toBe(null)
    expect(await switchScene(engine, menu)).toBe(true)
    expect(getScene(engine)).toBe(menu)
    engine.step(0)
    // Later than `enter`, and nested.
    addChild(engine, createNode(engine), createNode(engine))
    expect(await switchScene(engine, level, { number: 2 })).toBe(true)
    engine.step(16)
    expect(log).toEqual(['enter menu', 'menu system', 'exit menu with 5 nodes', 'enter level 2'])
    expect(engine.systems.length).toBe(systems)
    expect(engine.graph.activeNodeCount).toBe(3)
    expect(engine.graph.isValid(player)).toBe(true)
  })

  it('waits for the end of the frame when a system asks for it', async () => {
    const { engine, log, menu, level } = setup()
    await switchScene(engine, menu)
    let switched: Promise<boolean> | undefined
    engine.addSystem('step', () => {
      switched ??= switchScene(engine, level, { number: 1 })
      log.push('asked')
    }, { name: 'ask', before: 'menu' })
    engine.addSystem('render', () => log.push(`render ${getScene(engine)?.name}`), { name: 'render' })
    engine.step(0)
    expect(await switched).toBe(true)
    engine.step(16)
    expect(log.slice(1)).toEqual(['asked', 'menu system', 'render menu', 'exit menu with 2 nodes', 'enter level 1', 'asked', 'render level'])
  })

  it('goes on with the current scene while loading, and gives what was loaded', async () => {
    const { engine, log, menu } = setup()
    await switchScene(engine, menu)
    let finishLoading!: (value: string) => void
    const slow = defineScene({
      name: 'slow',
      load: (_, data: number) => new Promise<string>((resolve) => { finishLoading = value => resolve(value + data) }),
      enter: (_, data, loaded) => {
        expectTypeOf(data).toEqualTypeOf<number>()
        expectTypeOf(loaded).toEqualTypeOf<string>()
        log.push(`enter with ${loaded}`)
      },
    })
    const switched = switchScene(engine, slow, 7)
    await Promise.resolve()
    engine.step(0)
    expect(getScene(engine)).toBe(menu)
    finishLoading('map')
    await switched
    expect(log).toEqual(['enter menu', 'menu system', 'exit menu with 2 nodes', 'enter with map7'])
  })

  it('applies only the last switch, even when an older one loads later', async () => {
    const { engine, log, level } = setup()
    const loads: (() => void)[] = []
    const slow = defineScene({ name: 'slow', load: () => new Promise<void>(resolve => loads.push(resolve)), enter: () => void log.push('enter slow') })
    const results = [switchScene(engine, slow), switchScene(engine, slow), switchScene(engine, level, { number: 1 })]
    expect(await results[2]).toBe(true)
    loads.reverse().forEach(load => load())
    expect(await Promise.all(results)).toEqual([false, false, true])
    expect(log).toEqual(['enter level 1'])
  })

  it('can be asked for on every step while it loads', async () => {
    const { engine } = setup()
    const load = vi.fn(() => new Promise<number>(resolve => setTimeout(resolve, 20, 1)))
    const slow = defineScene<{ number: number }, number>({ name: 'slow', load, enter: () => {} })
    const first = switchScene(engine, slow, { number: 1 })
    expect(getPendingScene(engine)).toBe(slow)
    const second = switchScene(engine, slow, { number: 1 })
    await expect(Promise.all([first, second])).resolves.toEqual([true, true])
    expect(load).toHaveBeenCalledTimes(1)
    expect(getPendingScene(engine)).toBeNull()

    // Other data is another request, and so is the same one once it has started.
    const third = switchScene(engine, slow, { number: 1 })
    const fourth = switchScene(engine, slow, { number: 2 })
    await expect(Promise.all([third, fourth])).resolves.toEqual([false, true])
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('can be asked for again after it failed to load', async () => {
    const { engine } = setup()
    const load = vi.fn(() => {
      throw new Error('offline')
    })
    const broken = defineScene({ name: 'broken', load, enter: () => {} })
    await expect(switchScene(engine, broken)).rejects.toThrow('offline')
    expect(getPendingScene(engine)).toBeNull()
    await expect(switchScene(engine, broken)).rejects.toThrow('offline')
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('restarts with the same data', async () => {
    const { engine, log, level } = setup()
    await expect(restartScene(engine)).rejects.toThrow('no scene to restart')
    await switchScene(engine, level, { number: 3 })
    await restartScene(engine)
    expect(log).toEqual(['enter level 3', 'enter level 3'])
    expect(engine.graph.activeNodeCount).toBe(2)
  })

  it('gives the same IDs to a level that is built again', async () => {
    const engine = new Engine()
    const built: number[][] = []
    const level = defineScene({
      name: 'level',
      enter: engine => void built.push(Array.from({ length: 5 }, () => createNode(engine))),
    })
    await switchScene(engine, level)
    // A game in between: nodes come and go in any order.
    for (const node of [built[0][3], built[0][0], built[0][4]])
      engine.graph.destroyNode(node)
    createNode(engine)
    await restartScene(engine)
    expect(built[1]).toEqual(built[0])
  })

  it('keeps the current scene when the next one cannot load', async () => {
    const { engine, menu } = setup()
    await switchScene(engine, menu)
    const broken = defineScene({ name: 'broken', load: () => Promise.reject(new Error('404')), enter: () => {} })
    await expect(switchScene(engine, broken)).rejects.toThrow('404')
    expect(getScene(engine)).toBe(menu)
  })

  it('leaves nothing behind when a scene fails to start', async () => {
    const { engine, menu, systems } = setup()
    const broken = defineScene({
      name: 'broken',
      enter: (engine) => {
        createNode(engine)
        engine.addSystem('step', () => {}, { name: 'broken' })
        throw new Error('oops')
      },
    })
    await switchScene(engine, menu)
    await expect(switchScene(engine, broken)).rejects.toThrow('oops')
    expect([getScene(engine), engine.graph.activeNodeCount, engine.systems.length]).toEqual([null, 1, systems])
    expect(await switchScene(engine, menu)).toBe(true)
  })

  it('can go to another scene from enter', async () => {
    const { engine, log, menu } = setup()
    let next: Promise<boolean> | undefined
    const intro = defineScene({ name: 'intro', enter: engine => void (next = switchScene(engine, menu)) })
    expect(await switchScene(engine, intro)).toBe(true)
    expect(await next).toBe(true)
    expect(log).toEqual(['enter menu'])
  })

  it('ends with the engine, also while loading', async () => {
    const { engine, log, menu, level } = setup()
    await switchScene(engine, menu)
    const pending = switchScene(engine, level, { number: 1 })
    engine.destroy()
    expect(await pending).toBe(false)
    expect(await switchScene(engine, menu)).toBe(false)
    expect(log.at(-1)).toBe('exit menu with 0 nodes')
    expect(getScene(engine)).toBe(null)
  })

  it('checks the data of the scene', () => {
    const { engine, menu, level } = setup()
    // @ts-expect-error: the level needs a number
    void (() => switchScene(engine, level))
    // @ts-expect-error: the menu needs nothing
    void (() => switchScene(engine, menu, 3))
  })
})
