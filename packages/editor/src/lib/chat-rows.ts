import type { ChatEntry } from '@ineka/agent/protocol'

export type ChatStep = Extract<ChatEntry, { kind: 'tool' }>
export type ChatRow = Exclude<ChatEntry, ChatStep> | { id: string, kind: 'steps', steps: ChatStep[] }

/** The conversation as it is shown: steps that follow each other are together, and a step that needs a permission is there once. */
export function getChatRows(entries: readonly ChatEntry[]): ChatRow[] {
  const rows: ChatRow[] = []
  for (const entry of entries) {
    const last = rows.at(-1)
    if (entry.kind === 'tool') {
      if (last?.kind === 'steps')
        last.steps.push(entry)
      else
        rows.push({ id: entry.id, kind: 'steps', steps: [entry] })
      continue
    }
    if (entry.kind === 'permission' && last?.kind === 'steps' && last.steps.at(-1)!.title === entry.title) {
      // Once it is allowed, what became of the step says more than the answer.
      if (entry.options.some(({ id, isAllowed }) => id === entry.answer && isAllowed))
        continue
      last.steps.pop()
      if (last.steps.length === 0)
        rows.pop()
    }
    rows.push(entry)
  }
  return rows
}
