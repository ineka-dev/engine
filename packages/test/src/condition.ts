import type { Engine, NodeId } from '@ineka/engine'
import { AddressError, explainMissing, findNode, findNodes, findPlace, getTraits, parseAddress } from './address'
import { readPlace } from './values'

const OPERATOR = /[=!]==?|[<>]=?/
const COUNT = /^count\((.+)\)$/

type Operand = (node?: NodeId) => unknown

/**
 * Reads a condition on the game, without running code: `Player.Transform.x > 100`, `count(Brick) == 0`,
 * `scene == "Level"`, `!Player.Player.isGrounded`. Several are joined with `&&`.
 *
 * With `forNode`, it is about one node at a time, and addresses start at the trait: `Health.value < 10`.
 */
export function parseCondition(engine: Engine, text: string, forNode: boolean = false): (node?: NodeId) => boolean {
  const tests = text.split('&&').map((part) => {
    const comparison = OPERATOR.exec(part)
    const left = part.slice(0, comparison?.index).trim()
    if (!comparison) {
      const isNegative = left.startsWith('!')
      const read = parseOperand(engine, isNegative ? left.slice(1).trim() : left, forNode)
      return (node?: NodeId) => Boolean(read(node)) !== isNegative
    }
    const [operator] = comparison
    const right = part.slice(comparison.index + operator.length).trim()
    const readLeft = parseOperand(engine, left, forNode)
    const readRight = parseOperand(engine, right, forNode)
    return (node?: NodeId) => compare(readLeft(node), operator, readRight(node))
  })
  return node => tests.every(test => test(node))
}

/** Reads `count(Brick)`, or gives null for another text. */
export function readCount(engine: Engine, text: string): (() => number) | null {
  const counted = COUNT.exec(text)
  if (!counted)
    return null
  const address = parseAddress(counted[1])
  // A name that nothing has yet can appear later, but a mistake would wait forever: only this one is refused.
  if (address.name !== undefined && findNodes(engine, address).length === 0 && /did you mean/.test(explainMissing(engine, address.name)))
    throw new AddressError(explainMissing(engine, address.name))
  return () => findNodes(engine, address).length
}

function compare(a: any, operator: string, b: any): boolean {
  switch (operator[0] + (operator.endsWith('=') ? '=' : '')) {
    case '==':
      return a === b
    case '!=':
      return a !== b
    case '<=':
      return a <= b
    case '>=':
      return a >= b
    case '<':
      return a < b
    default:
      return a > b
  }
}

export function parseOperand(engine: Engine, text: string, forNode: boolean): Operand {
  if (/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?$/i.test(text))
    return () => Number(text)
  if (text === 'true' || text === 'false')
    return () => text === 'true'
  if (text === 'null')
    return () => null
  if (/^(?:'[^']*'|"[^"]*")$/.test(text))
    return () => text.slice(1, -1)
  if (text === 'scene')
    return () => engine.context.scenes ? (engine.context.scenes as { current: string | null }).current : null
  if (text === 'paused')
    return () => engine.isPaused

  const count = readCount(engine, text)
  if (count)
    return count

  if (forNode) {
    const [trait, field, ...rest] = text.split('.')
    if (field === undefined || !getTraits(engine).has(trait))
      throw new AddressError(`"${text}" is not a value of a node: write a trait and a field, as in Health.value`)
    return (node) => {
      const instance = getTraits(engine).get(trait)!
      return instance.hasNode(node!) ? readPlace(engine, findPlace(engine, { path: [trait, field, ...rest] }, node!)) : undefined
    }
  }

  const address = parseAddress(text)
  if (address.path.length === 0)
    throw new AddressError(`"${text}" is not a value. Write Player.Transform.x, count(${text}), or "${text}" with quotes for a text`)
  // Says now what is wrong with it. Later, a node that is gone has no value.
  findPlace(engine, address, findNode(engine, address))
  return () => {
    const nodes = address.id !== undefined && !engine.graph.isValid(address.id) ? [] : findNodes(engine, address)
    return nodes.length === 0 ? undefined : readPlace(engine, findPlace(engine, address, findNode(engine, address)))
  }
}
