import type { Engine } from '@ineka/engine'
import { actionsPlugin, defineActions, getActionVector, isActionPressed } from '@ineka/actions'
import { Collider, collisionPlugin, forEachContactStarted } from '@ineka/collision'
import { addChild, createNode, defineSystem, defineTrait, destroyNode, Name, nodeRef, removeTrait, Transform } from '@ineka/engine'
import { AXES, gamepadPlugin, getAxis, isPadDown } from '@ineka/gamepad'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Body, physicsPlugin, Velocity } from '@ineka/physics'
import { getPointer, isPointerPressed, pointerPlugin } from '@ineka/pointer'
import { defineScene, switchScene } from '@ineka/scene'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestGame, drive } from '../src'

const Player = defineTrait({ speed: 120, isHurt: false, target: nodeRef(), bag: { coins: 0 } }, { name: 'Player' })
const Coin = defineTrait({}, { name: 'Coin' })
const Gameplay = defineActions('gameplay', { jump: ['keyboard:Space'], move: { left: ['keyboard:ArrowLeft'], right: ['gamepad:DPAD', 'keyboard:ArrowRight'] } })

const Level = defineScene<{ coins: number }, number>({
  name: 'Level',
  load: async (_, { coins }) => {
    await new Promise(resolve => setTimeout(resolve, 5))
    return coins
  },
  enter(engine, _, coins) {
    const player = createNode(engine, [Name({ value: 'Hero' }), Transform({ x: 0, y: 0 }), Player(), Collider({ radius: 10 })])
    addChild(engine, engine.rootNode, player)
    for (let i = 0; i < coins; i++)
      addChild(engine, engine.rootNode, createNode(engine, [Name({ value: 'Coin' }), Transform({ x: 100 * (i + 1) }), Coin(), Collider({ radius: 5, isSensor: true })]))
    engine.addSystem('fixed-step', defineSystem([Transform, Player], (_, delta, id, transform, { data }) => {
      transform.data.x[id] += getActionVector(engine, Gameplay.move).x * data.speed[id] * delta
      if (isActionPressed(engine, Gameplay.jump))
        transform.data.y[id] -= 50
    }), { name: 'move', before: 'collision' })
    engine.addSystem('fixed-step', () => forEachContactStarted(engine, Player, Coin, (_, coin) => destroyNode(engine, coin)), { name: 'collect', after: 'collision' })
  },
})

async function setup(engine: Engine): Promise<void> {
  engine.use(keyboardPlugin()).use(actionsPlugin([Gameplay])).use(collisionPlugin())
  await switchScene(engine, Level, { coins: 2 })
}

describe('test game', () => {
  it('plays a level with the actions of the player', async () => {
    using game = await createTestGame(setup)
    const report = await game.advance({ steps: 60, hold: ['gameplay.move.right'], watch: ['Hero.Transform.x'] })
    expect(game.get('Hero.Transform.x')).toBeCloseTo(120, 3)
    expect(report).toMatchObject({ steps: 60, destroyed: { Coin: 1 }, watched: { 'Hero.Transform.x': { from: 0, to: 120, min: 0, max: 120 } } })
    expect(report.watched!['Hero.Transform.x'].samples.length).toBeLessThanOrEqual(13)
    // Nothing stays pressed.
    await game.advance({ steps: 10 })
    expect(game.get('Hero.Transform.x')).toBeCloseTo(120, 3)
  })

  it('presses for one step', async () => {
    using game = await createTestGame(setup)
    await game.advance({ steps: 10, press: ['gameplay.jump'] })
    expect(game.get('Hero.Transform.y')).toBe(-50)
  })

  it('only follows what changes, and tells a trait from a name', async () => {
    using game = await createTestGame(setup)
    const { watched } = await game.advance({ steps: 5, watch: ['Hero.Transform.x'] })
    expect(watched!['Hero.Transform.x']).toEqual({ from: 0, to: 0, min: 0, max: 0, samples: [] })
    const [first] = game.findAll('Coin')
    removeTrait(game.engine, first, Coin)
    expect([game.count('Coin'), game.count('[Coin]')]).toEqual([2, 1])
    expect(() => game.find('[Cion]')).toThrow('did you mean Coin')
  })

  it('follows a count, lists chosen values, and stops when the game is too slow', async () => {
    using game = await createTestGame(setup)
    const { watched } = await game.advance({ steps: 60, hold: ['gameplay.move.right'], watch: ['count(Coin)'] })
    expect(watched!['count(Coin)']).toMatchObject({ from: 2, to: 1 })
    expect(game.list({ target: 'Collider', fields: ['Player.speed', 'Transform.y'] }).nodes.map(({ values }) => values))
      .toEqual([{ 'Player.speed': 120, 'Transform.y': 0 }, { 'Player.speed': null, 'Transform.y': 0 }])
    expect(await game.advance({ steps: 1e6, maxSeconds: 0.05 })).toMatchObject({ isTooSlow: true })
  })

  it('stops when a condition is true', async () => {
    using game = await createTestGame(setup)
    const { steps, reached } = await game.advance({ until: 'count(Coin) == 0', hold: ['keyboard:ArrowRight'] })
    expect(reached).toBe(true)
    expect(steps).toBeGreaterThan(80)
    expect(steps).toBeLessThan(100)
    await expect(game.until('Hero.Transform.x > 5000 && !Hero.Player.isHurt', { steps: 5, watch: ['Hero.Transform.x'] }))
      .rejects
      .toThrow(/still false after 5 steps\. Hero\.Transform\.x went from/)
  })

  it('waits for the scenes that load', async () => {
    using game = await createTestGame(setup)
    void switchScene(game.engine, Level, { coins: 5 })
    const report = await game.advance({ steps: 1 })
    expect(report.steps).toBe(1)
    expect(game.count('Coin')).toBe(5)
    game.set('Hero.Transform.x', 7)
    await game.restart()
    expect(game.get('Hero.Transform.x')).toBe(0)
  })

  it('gives the same random numbers each time, and puts the real ones back', async () => {
    const { random } = Math
    const roll = async (): Promise<number[]> => {
      using _ = await createTestGame()
      return [Math.random(), Math.random()]
    }
    const first = await roll()
    expect(await roll()).toEqual(first)
    expect(first[0]).not.toBe(first[1])
    expect(Math.random).toBe(random)
  })

  it('serves the files of a folder', async () => {
    using game = await createTestGame(undefined, { files: 'packages/test' })
    expect(game.steps).toBe(0)
    expect(await (await fetch('/package.json')).json()).toMatchObject({ name: '@ineka/test' })
    expect((await fetch('/nope.json')).status).toBe(404)
    expect((await fetch('/../../package.json')).status).toBe(404)
  })

  it('cleans up when the setup fails', async () => {
    const { random } = Math
    await expect(createTestGame(() => {
      throw new Error('no level')
    })).rejects.toThrow('no level')
    expect(Math.random).toBe(random)
  })
})

describe('driver', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('fails with a system, or only remembers it', async () => {
    const fail = (): never => {
      throw new Error('boom')
    }
    using strict = await createTestGame(engine => engine.addSystem('step', fail, { name: 'fail' }))
    expect(() => strict.step()).toThrow('Error in system fail: boom')
    using tolerant = await createTestGame(engine => engine.addSystem('step', fail, { name: 'fail' }), { throwErrors: false })
    expect((await tolerant.advance({ steps: 3 })).errors).toEqual([expect.stringContaining('Error in system fail: boom')])
  })

  it('runs exact steps, whatever the speed of the game', async () => {
    using game = await createTestGame()
    let deltas = 0
    game.engine.addSystem('step', (_, delta) => {
      deltas += delta
    })
    for (const scale of [1, 0.5, 2, 0.01]) {
      game.engine.time.scale = scale
      game.steps = 0
      deltas = 0
      game.step(20)
      expect(game.steps).toBe(20)
      expect(deltas).toBeCloseTo(20 / 60, 2)
    }
    game.engine.pause()
    game.step(3)
    expect(game.steps).toBe(20)
  })

  it('takes a running game off the clock and gives it back', async () => {
    const frames: ((now: number) => void)[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => frames.push(callback))
    vi.stubGlobal('cancelAnimationFrame', () => frames.splice(0))
    using game = await createTestGame()
    game.release()
    game.engine.run()
    const driver = drive(game.engine)
    expect(driver.isHeld).toBe(false)
    driver.step()
    expect(driver.isHeld).toBe(true)
    expect(game.engine.isRunning).toBe(false)
    driver.dispose()
    expect(game.engine.isRunning).toBe(true)
    vi.unstubAllGlobals()
    game.engine.stop = () => {}
  })

  it('moves the devices', async () => {
    using game = await createTestGame(engine => engine.use(keyboardPlugin()).use(gamepadPlugin({ deadzone: 0 })).use(pointerPlugin()))
    const seen: unknown[] = []
    game.engine.addSystem('fixed-step', (engine) => {
      seen.push([isKeyPressed(engine, 'SPACE'), isPadDown(engine, 'A'), getAxis(engine, 'LEFT_X'), isPointerPressed(engine), getPointer(engine)?.view.x])
    })
    expect(AXES.LEFT_X).toBe(0)
    game.movePointer(30, 40).press('keyboard:Space').press('gamepad:A').press('gamepad:LEFT_X-', 0.5).press('pointer:LEFT')
    game.step(2).releaseAll().step()
    expect(seen).toEqual([[true, true, -0.5, true, 30], [false, true, -0.5, false, 30], [false, false, 0, false, 30]])
  })

  it('explains what is wrong with a control', async () => {
    using game = await createTestGame(setup)
    expect(() => game.press('gameplay.jmup')).toThrow('did you mean gameplay.jump?')
    expect(() => game.press('mouse:LEFT')).toThrow('The game has no mouse to use mouse:LEFT. It has keyboard')
  })

  it('reads and changes values', async () => {
    using game = await createTestGame(setup)
    game.set('Hero.Player.isHurt', true).set('Hero.Player.bag.coins', 3).set('Player.speed', 50)
    const coin = game.list({ target: 'Coin' }).nodes[0].address
    game.set('Hero.Player.target', coin)
    expect(game.describe('Hero')).toMatchObject({ parent: 'Root#0', world: { x: 0, y: 0 }, traits: { Player: { speed: 50, isHurt: true, target: coin, bag: { coins: 3 } } } })
    expect(() => game.set('Hero.Player.speed', 'fast')).toThrow('Player.speed takes a number, not "fast"')
    expect(() => game.set('Hero.Player.isHurt', 1)).toThrow('true or false')
  })

  it('explains what is wrong with an address', async () => {
    using game = await createTestGame(setup)
    expect(() => game.get('Hreo.Transform.x')).toThrow('did you mean Hero?')
    expect(() => game.get('Hero.x')).toThrow('did you mean Transform.x?')
    expect(() => game.get('Hero.Player.sped')).toThrow('did you mean speed?')
    expect(() => game.get('Coin.Transform.x')).toThrow(/2 nodes match Coin: choose one, such as Coin#\d/)
    expect(() => game.get('Hero')).toThrow('Hero is a node')
    expect(() => game.get('Hero#999.Transform.x')).toThrow('Hero#999 does not exist')
    await expect(game.advance({ until: 'count(Coins) == 0' })).rejects.toThrow('did you mean Coin?')
    await expect(game.advance({ until: 'scene == Level' })).rejects.toThrow('with quotes')
  })

  it('lists nodes in parts', async () => {
    using game = await createTestGame(setup)
    expect(game.list({ target: 'Coin', where: 'Transform.x > 150' })).toMatchObject({ total: 1, allHave: ['Transform', 'Collider', 'Coin'], nodes: [{ x: 200 }] })
    expect(game.list({ target: 'Collider' })).toMatchObject({ total: 3, allHave: ['Transform', 'Collider'], nodes: [{ traits: ['Player'] }, { traits: ['Coin'] }, { traits: ['Coin'] }] })
    expect(game.list({ limit: 1 })).toMatchObject({ total: 4, nextOffset: 1 })
    expect(() => game.list({ target: 'Coin', where: 'Health.value > 1' })).toThrow('is not a value of a node')
  })

  it('sums the game up, with the mistakes that make no noise', async () => {
    using game = await createTestGame(setup)
    addChild(game.engine, game.engine.rootNode, createNode(game.engine, [Name({ value: 'Big boss' }), Transform({ x: Number.NaN }), Velocity()]))
    expect(game.summarize()).toMatchObject({
      scene: 'Level',
      state: 'held',
      nodes: { 'Coin': 2, 'Hero': 1, 'Big boss': 1 },
      systems: { 'fixed-step': ['move', 'collision', 'collect'] },
      actions: { 'gameplay.jump': ['keyboard:Space'] },
      devices: ['keyboard'],
      problems: [expect.stringMatching(/"Big boss"#\d+\.Transform\.x is NaN/), expect.stringContaining('1 node has Velocity, which does nothing without the plugin physics')],
    })
    expect(game.get('"Big boss".Velocity.x')).toBe(0)
  })

  it('tells what a node touches', async () => {
    using game = await createTestGame((engine) => {
      engine.use(collisionPlugin()).use(physicsPlugin({ gravity: 900 }))
      createNode(engine, [Name({ value: 'Ground' }), Transform({ y: 100 }), Collider({ width: 200, height: 20 })])
      createNode(engine, [Name({ value: 'Box' }), Transform({ y: 50 }), Collider({ width: 10, height: 10 }), Body()])
    })
    await game.advance({ steps: 60 })
    expect(game.describe('Box').touching).toMatchObject([{ node: expect.stringMatching(/^Ground#/), normal: { x: 0, y: -1 } }])
    expect(game.describe('Ground').touching).toMatchObject([{ normal: { x: 0, y: 1 } }])
  })

  it('runs the commands of the game', async () => {
    using game = await createTestGame()
    game.engine.commands.set('add', { name: 'add', run: (a: number, b: number) => a + b })
    expect(await game.run('add', 1, 2)).toBe(3)
    await expect(game.run('adds')).rejects.toThrow('It has add')
  })
})
