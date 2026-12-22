import { afterEach, describe, expect, it, vi } from 'vitest'
import { Engine, findSimilarName } from '../src'

afterEach(() => vi.restoreAllMocks())

describe('similar names', () => {
  it('finds what was probably meant', () => {
    const known = ['physics', 'collision', 'input']
    expect(findSimilarName('physcis', known)).toBe('physics')
    expect(findSimilarName('Colision', known)).toBe('collision')
    for (const name of ['animation', 'x', 'in', 'outputs'])
      expect(findSimilarName(name, known), name).toBeUndefined()
  })
})

describe('the order of systems', () => {
  function getWarnings(add: (engine: Engine) => void): string[] {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const engine = new Engine()
    engine.addSystem('fixed-step', () => {}, { name: 'physics' })
    add(engine)
    for (let i = 1; i < 4; i++)
      engine.step(i * 20)
    return warn.mock.calls.flat()
  }

  it('tells about a misspelled name, once', () => {
    expect(getWarnings(engine => engine.addSystem('fixed-step', () => {}, { name: 'rules', after: 'physcis' })))
      .toEqual(['System rules runs after "physcis", which does not exist: did you mean "physics"?'])
  })

  it('tells about a system of another phase', () => {
    expect(getWarnings(engine => engine.addSystem('step', () => {}, { name: 'rules', after: 'physics' })))
      .toEqual(['System rules cannot run after physics: it is in the step phase, and physics in the fixed-step phase'])
  })

  it('accepts the name of a package that is not there, and one that comes later', () => {
    expect(getWarnings((engine) => {
      engine.addSystem('fixed-step', () => {}, { name: 'rules', after: ['tweens', 'enemies'] })
      engine.addSystem('fixed-step', () => {}, { name: 'enemies' })
    })).toEqual([])
  })
})
