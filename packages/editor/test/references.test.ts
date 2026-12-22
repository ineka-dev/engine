import type { Command, NodeId } from '@ineka/engine'
import type { LogEntry } from '../src/lib/logs'
import type { ReferenceSource } from '../src/lib/references'
import { addChild, addTrait, createNode, defineTrait, destroyNode, Engine, Name, Transform } from '@ineka/engine'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMessage, completeReference, explainReference, findReferences, findSentNodes, findTarget, getReference, writeMessage } from '../src/lib/references'

const getter = vi.fn(() => 1)
const onRun = vi.fn()
const run = (): void => onRun()

let engine: Engine
let source: ReferenceSource
let ball: NodeId
let boss: NodeId
let bricks: NodeId[]

beforeEach(() => {
  getter.mockClear()
  engine = new Engine()
  const Enemy = defineTrait({ speed: 5, isAngry: false, plan: null as unknown }, { name: 'Enemy' })
  const plan = Object.defineProperty({ steps: ['wait'] }, 'next', { enumerable: true, get: getter })
  const add = (name: string, x: number): NodeId => {
    const node = createNode(engine, [Name({ value: name }), Transform({ x })])
    addChild(engine, engine.rootNode, node)
    return node
  }
  ball = add('Ball', 412.5)
  boss = add('Big boss', 20)
  bricks = Array.from({ length: 40 }, (_, index) => add('Brick', index))
  addTrait(engine, boss, Enemy, { speed: 9, plan })
  engine.addSystem('step', () => {}, { name: 'move' })
  const command: Command = { name: 'win', run, description: 'Win the level' }
  const logs: LogEntry[] = [{ id: 0, level: 'error', text: 'TypeError: no', time: new Date(), count: 2 }]
  source = { engine, logs, selection: [], commands: new Map([['win', command]]) }
})

const read = (label: string): any => JSON.parse(findTarget(label, source).read())
const complete = (text: string): string[] => completeReference(text, text.length, source)!.suggestions.map(({ label }) => label)
const detail = (text: string, label: string): string => completeReference(text, text.length, source)!.suggestions.find(suggestion => suggestion.label === label)!.detail

describe('references in a text', () => {
  it('are found, without what follows them', () => {
    const text = 'Why is @Ball.Transform.x wrong, and @"Big boss"#3? See @logs. Then @system:move (@command:win) or @#12!'
    expect(findReferences(text).map(({ label }) => label)).toEqual(['@Ball.Transform.x', '@"Big boss"#3', '@logs', '@system:move', '@command:win', '@#12'])
    const { start, end } = findReferences(text)[0]
    expect(text.slice(start, end)).toBe('@Ball.Transform.x')
  })

  it('are not the address of a person or a package', () => {
    expect(findReferences('me@example.com uses @ineka/engine and @ alone')).toEqual([])
  })
})

describe('what references lead to', () => {
  it('nodes', () => {
    expect(findTarget('@Ball', source)).toMatchObject({ kind: 'node', nodes: [ball] })
    expect(read('@Ball')).toMatchObject({ address: `Ball#${ball}`, traits: { Transform: { x: 412.5 } } })
    expect(findTarget('@"Big boss"', source).nodes).toEqual([boss])
    expect(findTarget(`@#${ball}`, source).nodes).toEqual([ball])
  })

  it('a bounded list when many nodes have the name', () => {
    const { total, nodes, example } = read('@Brick')
    expect(total).toBe(40)
    expect(nodes).toHaveLength(30)
    expect(nodes[1]).toEqual({ address: `Brick#${bricks[1]}`, x: 1, y: 0 })
    expect(example.address).toBe(`Brick#${bricks[0]}`)
    expect(Object.keys(read('@Brick.Transform.x').values)).toHaveLength(30)
  })

  it('values and traits', () => {
    expect(findTarget('@Ball.Transform.x', source).kind).toBe('value')
    expect(read('@Ball.Transform.x')).toEqual({ address: `Ball#${ball}.Transform.x`, value: 412.5 })
    expect(findTarget('@Ball.Transform', source).kind).toBe('trait')
    expect(read('@Ball.Transform').value).toMatchObject({ x: 412.5, y: 0 })
    expect(read('@Enemy.isAngry')).toEqual({ address: `"Big boss"#${boss}.Enemy.isAngry`, value: false })
    expect(read('@"Big boss".Enemy.plan.steps').value).toEqual(['wait'])
    expect(findTarget('@Enemy', source)).toMatchObject({ kind: 'trait', nodes: [boss] })
    expect(read('@Enemy')).toMatchObject({ trait: 'Enemy', total: 1, fields: { speed: { kind: 'number', default: 5 } } })
  })

  it('the selection, the console, systems, commands and the scene', () => {
    expect(explainReference('@selection', source)).toBe('Nothing is selected')
    source.selection = [ball, boss]
    expect(findTarget('@selection', source).nodes).toEqual([ball, boss])
    expect(Object.values(read('@selection.Transform.x').values)).toEqual([412.5, 20])
    expect(findTarget('@logs', source).read()).toMatch(/^[\d:]+ error: TypeError: no \(×2\)$/)
    expect(read('@system:move')).toEqual({ system: 'move', phase: 'step', isEnabled: true, orderInPhase: ['move'] })
    expect(read('@command:win')).toEqual({ command: 'win', usage: 'win()', description: 'Win the level' })
    expect(read('@scene').nodes).toMatchObject({ Brick: 40 })
    expect(onRun).not.toHaveBeenCalled()
  })

  it('nowhere, with an explanation', () => {
    expect(explainReference('@Brik', source)).toContain('did you mean Brick?')
    expect(explainReference('@Ball.Transform.z', source)).toContain('Transform has no field z')
    expect(explainReference('@system:moev', source)).toBe('No system is called moev: did you mean move?')
    expect(explainReference('@"Big boss".Enemy.plan.next', source)).toContain('leads nowhere')
    expect(explainReference('@screen', source)).toBe('This game draws nothing')
    expect(getter).not.toHaveBeenCalled()
  })
})

describe('messages', () => {
  it('take each reference once, and leave the unknown ones in the text', () => {
    const message = buildMessage('@Ball and @Ball, not @Nobody', source)
    expect(message.text).toBe('@Ball and @Ball, not @Nobody')
    expect(message.references.map(({ label, kind }) => [label, kind])).toEqual([['@Ball', 'node']])
  })

  it('keep the nodes they were about', () => {
    source.selection = [ball, boss]
    const [selected, value, bricks_] = buildMessage('@selection @selection.Transform.x @Brick', source).references
    source.selection = []
    expect(findSentNodes(selected, source)).toEqual([ball, boss])
    expect(findSentNodes(bricks_, source)).toEqual(bricks)
    destroyNode(engine, ball)
    expect(findSentNodes(value, source)).toEqual([boss])
  })

  it('can be copied with the values', () => {
    expect(writeMessage(buildMessage('Why @Ball.Transform.x?', source)))
      .toBe(`Why @Ball.Transform.x?\n\nFrom the running game:\n\n@Ball.Transform.x:\n\`\`\`json\n{\n  "address": "Ball#${ball}.Transform.x",\n  "value": 412.5\n}\n\`\`\``)
    expect(writeMessage({ text: 'Hello', references: [] })).toBe('Hello')
  })

  it('name nodes as shortly as possible', () => {
    expect(getReference(engine, [ball], '.Transform.x')).toBe('@Ball.Transform.x')
    expect(getReference(engine, [boss])).toBe('@"Big boss"')
    expect(getReference(engine, [bricks[2]])).toBe(`@Brick#${bricks[2]}`)
    expect(getReference(engine, bricks)).toBe('@Brick')
    expect(getReference(engine, [ball, boss])).toBe('@Ball @"Big boss"')
    expect(getReference(engine, bricks.slice(0, 9), '.Transform')).toBe('@selection.Transform')
    const [nameless, logs] = ['', 'logs'].map(value => createNode(engine, [Name({ value })]))
    expect(getReference(engine, [nameless])).toBe(`@#${nameless}`)
    expect(getReference(engine, [logs])).toBe('@"logs"')
    expect(findTarget('@"logs"', source).nodes).toEqual([logs])
  })
})

describe('completion', () => {
  it('starts at an @, and nowhere else', () => {
    expect(completeReference('Ball', 4, source)).toBeNull()
    expect(completeReference('me@Ba', 5, source)).toBeNull()
    expect(completeReference('see @Ball now', 13, source)).toBeNull()
    expect(completeReference('see @Ba now', 7, source)!.from).toBe(4)
  })

  it('lists nodes with counts, then traits', () => {
    const names = complete('@')
    expect(names.slice(0, 4)).toEqual(['logs', 'scene', 'Ball', 'Big boss'])
    expect(names.filter(name => name === 'Brick')).toHaveLength(1)
    expect(detail('@', 'Brick')).toBe('40 nodes')
    expect(detail('@', 'Ball')).toBe(`#${ball}`)
    expect(detail('@', 'Enemy')).toBe('Trait of 1 node')
    expect(completeReference('@big', 4, source)!.suggestions[0].insert).toBe('@"Big boss"')
    expect(complete('@"big b')).toEqual(['Big boss'])
  })

  it('goes on after a dot, with the current values', () => {
    expect(complete('@Ball.')).toContain('Transform')
    expect(complete('@"Big boss".En')).toEqual(['Enemy'])
    expect(detail('@Ball.Transform.', 'x')).toBe('412.5')
    expect(detail('@Brick.Transform.', 'x')).toBe('Different values')
    expect(detail('@Brick.Transform.', 'y')).toBe('0')
    expect(complete('@Enemy.')).toEqual(['speed', 'isAngry', 'plan', 'Transform'])
    expect(completeReference('@Enemy.sp', 9, source)!.suggestions[0].insert).toBe('@Enemy.speed')
    expect(complete('@Enemy.plan.')).toEqual(['steps'])
    expect(complete('@Nobody.')).toEqual([])
    expect(getter).not.toHaveBeenCalled()
  })

  it('finds one node by its number, systems and commands', () => {
    expect(complete(`@Brick#${bricks[3]}`)[0]).toBe(`#${bricks[3]}`)
    expect(detail('@Brick#', `#${bricks[3]}`)).toBe('3, 0')
    expect(complete('@move')).toEqual(['system:move'])
    expect(complete('@system:')).toEqual(['system:move', 'system:transform'])
    expect(complete('@win')).toEqual(['command:win'])
    expect(onRun).not.toHaveBeenCalled()
  })
})
