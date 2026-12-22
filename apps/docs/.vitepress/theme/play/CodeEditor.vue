<script setup lang="ts">
import { autocompletion } from '@codemirror/autocomplete'
import { indentWithTab } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { basicSetup } from 'codemirror'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { complete } from './complete'
import { scrub } from './scrub'

const props = defineProps<{
  /** The line to show first. */
  line?: number
}>()
const code = defineModel<string>({ required: true })
const host = ref<HTMLElement>()
let view: EditorView | undefined

// The colors of the code in the guides.
const colors = HighlightStyle.define([
  { tag: [t.keyword, t.operator, t.modifier, t.definitionKeyword], color: 'var(--code-keyword)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--code-string)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--code-number)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.typeName, t.className], color: 'var(--code-function)' },
  { tag: [t.comment], color: 'var(--code-comment)' },
])
const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '13px', backgroundColor: 'transparent', color: 'var(--fndn-ink)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono, monospace)', lineHeight: '1.65', overscrollBehavior: 'contain' },
  '.cm-content': { padding: '0.75rem 0', caretColor: 'var(--fndn-ink)' },
  '.cm-gutters': { backgroundColor: 'transparent', color: 'var(--fndn-ink-3)', border: '0' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--fndn-hover)' },
  '.cm-cursor': { borderInlineStartColor: 'var(--fndn-ink)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--fndn-accent-tint) !important' },
  '.cm-scrub': { cursor: 'ew-resize', borderBottom: '1px dashed var(--fndn-ink-3)' },
  '.cm-scrub:hover': { backgroundColor: 'var(--fndn-accent-tint)', borderBottomColor: 'var(--fndn-accent)' },
  '.cm-tooltip': { backgroundColor: 'var(--fndn-surface)', color: 'var(--fndn-ink)', border: '0', borderRadius: '8px', boxShadow: 'var(--fndn-shadow-raised, 0 8px 24px rgb(0 0 0 / .2))', overflow: 'hidden' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--fndn-hover-2)', color: 'var(--fndn-ink)' },
  '.cm-completionDetail': { color: 'var(--fndn-ink-2)', fontStyle: 'normal' },
  '.cm-panels': { backgroundColor: 'var(--fndn-surface)', color: 'var(--fndn-ink)' },
})

onMounted(() => {
  view = new EditorView({
    parent: host.value!,
    state: EditorState.create({
      doc: code.value,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        javascript({ typescript: true }),
        indentUnit.of('  '),
        syntaxHighlighting(colors),
        theme,
        scrub,
        autocompletion({ override: [complete] }),
        EditorView.contentAttributes.of({ 'aria-label': 'The code of the game' }),
        EditorView.updateListener.of(update => update.docChanged && (code.value = update.state.doc.toString())),
      ],
    }),
  })
  // `scrollIntoView` would move the page as well.
  if (props.line && props.line > 1) {
    const { from } = view.state.doc.line(Math.min(props.line, view.state.doc.lines))
    view.requestMeasure({
      read: () => view!.lineBlockAt(from).top,
      write: top => view!.scrollDOM.scrollTop = top,
    })
  }
})
onBeforeUnmount(() => view?.destroy())

watch(code, (value) => {
  if (view && value !== view.state.doc.toString())
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
})
</script>

<template>
  <div ref="host" class="code-editor h-full min-h-0" />
</template>

<style>
:root { --code-keyword: #d73a49; --code-string: #032f62; --code-number: #005cc5; --code-function: #6f42c1; --code-comment: #6a737d; }
html.dark { --code-keyword: #f97583; --code-string: #9ecbff; --code-number: #79b8ff; --code-function: #b392f0; --code-comment: #7d8791; }
html.is-scrubbing, html.is-scrubbing * { cursor: ew-resize !important; user-select: none !important; }
html.is-scrubbing iframe { pointer-events: none; }
</style>
