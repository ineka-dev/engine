import type { NodeId, TraitInstance } from '@ineka/engine'
import type { ReferenceSource } from './references'
import { getName, getNodeTraits, listNodeIds } from '@ineka/test'
import { getReference } from './references'

const TUNABLE = /speed|velocity|force|gravity|jump|power|damage|health/i

/** Three questions about this very game, to start a conversation. */
export function suggestQuestions({ engine, logs, selection }: ReferenceSource): string[] {
  const nodes = listNodeIds(engine).filter(id => id !== engine.rootNode && getName(engine, id) !== '')
  const countTraits = (id: NodeId): number => getNodeTraits(engine, id).length
  // What has the most behavior is what the game is about.
  const main = selection.length > 0 ? selection : nodes.sort((a, b) => countTraits(b) - countTraits(a)).slice(0, 1)
  const value = findTunable({ engine, nodes: [...main, ...nodes] })

  return [
    logs.some(({ level }) => level === 'error') && 'Why does the game log this error? @logs',
    main.length > 0 && `How does ${getReference(engine, main)} work?`,
    value && `What would change with a higher ${value}?`,
    engine.context.view && 'What could look better? @screen',
    'Give me a tour of this game: @scene',
  ].filter(text => typeof text === 'string').slice(0, 3)
}

function findTunable({ engine, nodes }: { engine: ReferenceSource['engine'], nodes: readonly NodeId[] }): string | null {
  // The traits of the game itself first: the ones of a plugin are the same everywhere.
  for (const isOwn of [true, false]) {
    for (const id of nodes) {
      const traits = getNodeTraits(engine, id).filter(({ def }) => !def.plugin === isOwn)
      const reference = findIn(id, traits)
      if (reference)
        return reference
    }
  }
  return null

  function findIn(id: NodeId, traits: readonly TraitInstance[]): string | null {
    for (const { def, data } of traits) {
      const column = def.columns.find(({ key, kind }) => kind === 'number' && TUNABLE.test(key) && data[key][id] !== 0 && !def.editor?.fields?.[key]?.readonly)
      if (column && /^[\w$-]+$/.test(def.name))
        return getReference(engine, [id], `.${def.name}.${column.key}`)
    }
    return null
  }
}
