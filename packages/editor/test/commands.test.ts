import type { Scope } from '../src/lib/complete'
import { Engine, Name, Transform } from '@ineka/engine'
import { describe, expect, it, vi } from 'vitest'
import { addCommand, getAddedCommands, getCommandLabel, getUsage, needsArguments } from '../src/lib/commands'
import { complete, getCallHint } from '../src/lib/complete'
import { getSignature } from '../src/lib/signature'
import { addCommand as addNothing } from '../src/stub'

describe('commands', () => {
  it('are added, replaced and removed', () => {
    const engine = new Engine()
    const removeFirst = addCommand(engine, 'win', () => 1)
    const removeSecond = addCommand(engine, 'win', () => 2, { description: 'Win the level' })
    removeFirst()
    expect(getAddedCommands(engine).get('win')!.run()).toBe(2)
    removeSecond()
    expect(getAddedCommands(engine).size).toBe(0)
  })

  it('leave with the plugin or the scene that added them', () => {
    const engine = new Engine()
    engine.use({ id: 'level', install: () => void addCommand(engine, 'win', () => {}) })
    expect(getAddedCommands(engine).has('win')).toBe(true)
    engine.uninstall('level')
    expect(getAddedCommands(engine).has('win')).toBe(false)
  })

  it('refuse a name that the console could not call', () => {
    const engine = new Engine()
    for (const name of ['win the level', '2x', 'delete', 'engine', ''])
      expect(() => addCommand(engine, name, () => {}), name).toThrow(TypeError)
  })

  it('are described from their code', () => {
    const spawn = { name: 'spawnBall', run: (count = 1, _at?: number) => count }
    expect(getCommandLabel(spawn)).toBe('Spawn ball')
    expect(getCommandLabel({ ...spawn, description: 'Add balls' })).toBe('Add balls')
    expect(getUsage({ name: 'go', run: (x: number, y: number) => x + y })).toBe('go(x, y)')
    expect(needsArguments(spawn)).toBe(false)
    expect(needsArguments({ name: 'go', run: (x: number) => x })).toBe(true)
  })

  it('are nothing in production', () => {
    const run = vi.fn()
    expect(() => (addNothing as typeof addCommand)(new Engine(), 'win', run)()).not.toThrow()
    expect(run).not.toHaveBeenCalled()
  })
})

describe('signatures', () => {
  it('read every way to write a function', () => {
    // eslint-disable-next-line no-new-func
    const read = (code: string): string | null => getSignature(new Function(`return ${code}`)())
    expect(read('() => 1')).toBe('()')
    expect(read('x => x')).toBe('(x)')
    expect(read('async (a, b = f(")")) => a')).toBe('(a, b = f(")"))')
    expect(read('function named(a) {}')).toBe('(a)')
    expect(read('({ method(a, ...rest) {} }).method')).toBe('(a, ...rest)')
    expect(read(`({ ${'a'.repeat(80)} }) => 1`)).toBe('(…)')
    expect(read('class { constructor(a) {} }')).toBeNull()
    expect(getSignature(Math.max)).toBeNull()
  })
})

describe('auto-complete', () => {
  const engine = new Engine()
  engine.get(Transform)
  const getter = vi.fn(() => 1)
  const run = vi.fn()
  const values: Record<string, unknown> = {
    engine,
    node: 3,
    Transform,
    Name,
    spawnBall: run,
    level: { number: 2, _secret: 1, get computed() { return getter() }, list: [{ title: 'a' }] },
  }
  const scope: Scope = {
    values,
    commands: new Map([['spawnBall', { name: 'spawnBall', description: 'Add balls', run: (count = 1) => count }]]),
    isTrait: value => typeof value === 'function' && 'schema' in value,
    call: (owner, method, argument) => owner === engine && method === 'get' && argument === Transform ? engine.get(Transform) : undefined,
  }
  const labels = (code: string): string[] => complete(code, code.length, scope).suggestions.map(({ label }) => label)

  it('completes commands, values and traits', () => {
    expect(complete('sp', 2, scope)).toEqual({ from: 0, suggestions: [{ label: 'spawnBall(count = 1)', detail: 'Add balls', insert: 'spawnBall(' }] })
    expect(complete('Tr', 2, scope).suggestions[0]).toEqual({ label: 'Transform', detail: 'trait', insert: 'Transform' })
    expect(labels('eng')[0]).toBe('engine')
    expect(labels('ENG')[0]).toBe('engine')
    expect(labels('1 + no')[0]).toBe('node')
  })

  it('completes members, through paths and `engine.get`', () => {
    expect(labels('level.')).toEqual(['number', 'computed', 'list'])
    expect(labels('level._')).toEqual(['_secret'])
    expect(labels('level.list[0].')).toEqual(['title'])
    expect(labels('level?.nu')).toEqual(['number'])
    expect(labels('engine.time.sc')).toContain('scale')
    expect(labels('engine.get(Transform).data.')).toEqual(expect.arrayContaining(['x', 'y', 'rotation']))
    expect(labels('spawnBall(engine.pau').some(label => label.startsWith('pause'))).toBe(true)
  })

  it('completes in the middle of the code', () => {
    const { from, suggestions } = complete('spaw(3)', 4, scope)
    expect([from, suggestions[0].insert]).toEqual([0, 'spawnBall'])
  })

  it('says nothing when there is nothing to say', () => {
    for (const code of ['', '1', '1.', 'spawnBall(', '"eng', '`level.', 'unknown.', 'node', 'spawnBall().', 'level.computed.'])
      expect(labels(code), code).toEqual([])
  })

  it('never runs the code of the game', () => {
    for (const code of ['level.', 'level.computed', 'level.computed.', 'spawnBall().', 'spawnBall(node).', 'level[computed].'])
      labels(code)
    expect(getter).not.toHaveBeenCalled()
    expect(run).not.toHaveBeenCalled()
  })

  it('survives an object that refuses to be looked at', () => {
    const { proxy, revoke } = Proxy.revocable({}, {})
    revoke()
    expect(complete('broken.a', 8, { ...scope, values: { broken: proxy } }).suggestions).toEqual([])
  })

  it('reminds how to call a function', () => {
    const hint = (code: string): string | null => getCallHint(code, code.length, scope)
    expect(hint('spawnBall(')).toBe('spawnBall(count = 1)  Add balls')
    expect(hint('spawnBall([1, ')).toBe('spawnBall(count = 1)  Add balls')
    expect(hint('engine.get(')).toMatch(/^get\(/)
    expect(hint('spawnBall(1)')).toBeNull()
    expect(hint('(1 + ')).toBeNull()
  })
})
