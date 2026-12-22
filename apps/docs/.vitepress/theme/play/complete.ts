import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { EditorView } from '@codemirror/view'

let names: Promise<Completion[]> | undefined

/** Everything that the packages export. A name that is not imported yet gets its import. */
async function getNames(): Promise<Completion[]> {
  const { data } = await import('../search.data')
  return data.filter(({ link }) => /\/(?:functions|variables)\//.test(link)).map(({ title, page, link }) => ({
    label: title,
    detail: page,
    type: link.includes('/functions/') ? 'function' : 'constant',
    apply: (view: EditorView, _: Completion, from: number, to: number) => insert(view, title, page, from, to),
  }))
}

function insert(view: EditorView, name: string, source: string, from: number, to: number): void {
  const code = view.state.doc.toString()
  const imports = new RegExp(`import \\{([^}]*)\\} from '${source.replace('/', '\\/')}'`).exec(code)
  const changes = [{ from, to, insert: name }]
  if (!imports)
    changes.push({ from: 0, to: 0, insert: `import { ${name} } from '${source}'\n` })
  else if (!imports[1].split(',').some(other => other.trim() === name))
    changes.push({ from: imports.index + imports[0].indexOf('}') - 1, to: imports.index + imports[0].indexOf('}') - 1, insert: `, ${name}` })
  view.dispatch(view.state.update({ changes, userEvent: 'input.complete' }))
  const added = changes[1]?.insert.length ?? 0
  view.dispatch({ selection: { anchor: from + added + name.length } })
}

export async function complete(context: CompletionContext): Promise<CompletionResult | null> {
  const word = context.matchBefore(/[a-z]\w*/i)
  if (!word || (word.text.length < 2 && !context.explicit) || /['"`.]$/.test(context.state.sliceDoc(Math.max(0, word.from - 1), word.from)))
    return null
  return { from: word.from, options: await (names ??= getNames()), validFor: /^\w*$/ }
}
