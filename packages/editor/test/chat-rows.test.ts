import type { ChatEntry } from '@ineka/agent/protocol'
import { expect, it } from 'vitest'
import { getChatRows } from '../src/lib/chat-rows'

const tool = (id: string, title: string = id): ChatEntry => ({ id, kind: 'tool', title, status: 'running' })
const ask = (title: string, answer?: string): ChatEntry => ({ id: 'ask', kind: 'permission', title, answer, options: [{ id: 'yes', label: 'Allow', isAllowed: true }, { id: 'no', label: 'Refuse', isAllowed: false }] })
const show = (entries: ChatEntry[]): string[] => getChatRows(entries).map(row => row.kind === 'steps' ? row.steps.map(({ id }) => id).join('+') : row.id)

it('puts together the steps that follow each other', () => {
  expect(show([tool('a'), tool('b'), { id: 'text', kind: 'agent', text: '' }, tool('c')])).toEqual(['a+b', 'text', 'c'])
})

it('shows a step and its permission as one thing', () => {
  expect(show([tool('a'), tool('b', 'Run'), ask('Run')])).toEqual(['a', 'ask'])
  expect(show([tool('b', 'Run'), ask('Run')])).toEqual(['ask'])
  expect(show([tool('a'), tool('b', 'Run'), ask('Run', 'yes'), tool('c')])).toEqual(['a+b+c'])
  for (const answer of ['no', 'cancelled'])
    expect(show([tool('b', 'Run'), ask('Run', answer), tool('c')])).toEqual(['ask', 'c'])
  expect(show([tool('b'), ask('Run', 'yes')])).toEqual(['b', 'ask'])
})
