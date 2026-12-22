import type { Range } from '@codemirror/state'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { syntaxTree } from '@codemirror/language'
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'

const mark = Decoration.mark({ class: 'cm-scrub', attributes: { title: 'Drag left or right to change it' } })

function findNumbers(view: EditorView): DecorationSet {
  const ranges: Range<Decoration>[] = []
  for (const { from, to } of view.visibleRanges)
    syntaxTree(view.state).iterate({ from, to, enter: node => void (node.name === 'Number' && ranges.push(mark.range(node.from, node.to))) })
  return Decoration.set(ranges)
}

/** Three digits that count: 1 for 220, 0.01 for 0.15. A whole number stays one. */
function getStep(text: string): number {
  const decimals = text.split('.')[1]?.length ?? 0
  if (decimals > 0)
    return 10 ** -decimals
  return Math.max(1, 10 ** (Math.floor(Math.log10(Math.max(1, Number(text)))) - 2))
}

function onPointerDown(event: PointerEvent, view: EditorView): boolean {
  if (event.button !== 0 || !(event.target as HTMLElement).closest('.cm-scrub'))
    return false
  const position = view.posAtDOM(event.target as HTMLElement)
  const node = syntaxTree(view.state).resolveInner(position, 1)
  const text = view.state.sliceDoc(node.from, node.to)
  if (node.name !== 'Number' || !/^[\d.]+$/.test(text))
    return false

  const [start, step, decimals] = [Number(text), getStep(text), text.split('.')[1]?.length ?? 0]
  let end = node.to
  let hasMoved = false
  const onMove = ({ clientX }: PointerEvent): void => {
    const distance = clientX - event.clientX
    // A click only puts the cursor there.
    if (!hasMoved && Math.abs(distance) < 4)
      return
    hasMoved = true
    document.documentElement.classList.add('is-scrubbing')
    const insert = Math.max(0, start + Math.round(distance / 3) * step).toFixed(decimals)
    if (insert === view.state.sliceDoc(node.from, end))
      return
    view.dispatch({ changes: { from: node.from, to: end, insert }, selection: { anchor: node.from }, userEvent: 'input.scrub' })
    end = node.from + insert.length
  }
  const onUp = (): void => {
    document.documentElement.classList.remove('is-scrubbing')
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', onUp)
    removeEventListener('pointercancel', onUp)
  }
  addEventListener('pointermove', onMove)
  addEventListener('pointerup', onUp)
  addEventListener('pointercancel', onUp)
  return false
}

/** Drag a number of the code to change it, while the game runs. */
export const scrub = [
  ViewPlugin.fromClass(class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = findNumbers(view)
    }

    update({ view, docChanged, viewportChanged, startState, state }: ViewUpdate): void {
      if (docChanged || viewportChanged || syntaxTree(startState) !== syntaxTree(state))
        this.decorations = findNumbers(view)
    }
  }, { decorations: plugin => plugin.decorations }),
  EditorView.domEventHandlers({ pointerdown: onPointerDown }),
]
