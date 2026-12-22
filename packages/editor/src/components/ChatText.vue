<script lang="ts">
import type { ChatReference as Reference } from '@ineka/agent/protocol'
import type { VNodeChild } from 'vue'
import type { Block, Inline } from '../lib/markdown'
import { computed, defineComponent, h } from 'vue'
import { parseMarkdown } from '../lib/markdown'
import { findReferences, findTarget, splitReferences } from '../lib/references'
import { useSession } from '../session'
import ChatReference from './ChatReference.vue'
import { Chip } from './ui/chip'

const CODE = 'm-0 max-h-60 overflow-auto rounded-chip bg-inset px-2 py-1.5 font-mono text-xs leading-5'

type Find = (label: string) => Reference | undefined

function renderText(text: string, find: Find): VNodeChild[] {
  return splitReferences(text, find).map(part => typeof part === 'string' ? part : h(ChatReference, { reference: part }))
}

function renderInline(parts: readonly Inline[], find: Find): VNodeChild[] {
  return parts.map((part) => {
    switch (part.type) {
      case 'text':
        return renderText(part.text, find)
      case 'code': {
        // Agents like to write addresses as code.
        const reference = findReferences(part.text)[0]?.label === part.text ? find(part.text) : undefined
        return reference ? h(ChatReference, { reference }) : h(Chip, () => part.text)
      }
      case 'bold':
        return h('strong', { class: 'font-medium' }, renderInline(part.children, find))
      case 'italic':
        return h('em', renderInline(part.children, find))
      case 'link':
        return h('a', { href: part.href, target: '_blank', rel: 'noopener noreferrer', class: 'rounded-chip text-accent-ink underline' }, renderInline(part.children, find))
    }
    return null
  })
}

function renderBlocks(blocks: readonly Block[], find: Find): VNodeChild[] {
  return blocks.map((block) => {
    switch (block.type) {
      case 'paragraph':
        return h('p', { class: 'm-0 whitespace-pre-wrap' }, renderInline(block.children, find))
      case 'heading':
        return h('p', { 'class': 'm-0 pt-1 font-medium', 'role': 'heading', 'aria-level': 3 }, renderInline(block.children, find))
      case 'code':
        // Reached with the keyboard, as it may scroll.
        return h('pre', { class: CODE, tabindex: 0 }, block.text)
      case 'list':
        return h(block.start === null ? 'ul' : 'ol', { class: ['m-0 flex flex-col gap-1 ps-4.5', block.start === null ? 'list-disc' : 'list-decimal'], start: block.start ?? undefined }, block.items.map(item => h('li', { class: 'marker:text-ink-3' }, h('div', { class: 'flex flex-col gap-1' }, renderBlocks(item, find)))))
      case 'quote':
        return h('blockquote', { class: 'm-0 flex flex-col gap-1.5 border-s-2 border-line ps-2.5 text-ink-2' }, renderBlocks(block.blocks, find))
      case 'rule':
        return h('hr', { class: 'm-0 w-full border-0 border-t border-line' })
    }
    return null
  })
}

/** What an agent has written. It is made of elements, never of HTML: nothing in it can run. */
export default defineComponent({
  props: { text: { type: String, required: true } },
  setup(props) {
    const blocks = computed(() => parseMarkdown(props.text))
    const labels = computed(() => [...new Set(findReferences(props.text).map(({ label }) => label))])
    const { chat, tick } = useSession()
    const second = computed(() => Math.floor(tick.value / 10))

    /** The kinds of the references that lead somewhere, as text: it is only written again when they change. */
    const kinds = computed(() => {
      if (labels.value.length === 0)
        return '{}'
      // Once per second: the game may still be loading.
      void second.value
      const source = chat.getSource()
      return JSON.stringify(Object.fromEntries(labels.value.flatMap((label) => {
        try {
          return [[label, findTarget(label, source).kind]]
        }
        catch {
          return []
        }
      })))
    })
    const references = computed(() => {
      const known = JSON.parse(kinds.value) as Record<string, string>
      return new Map(Object.entries(known).map(([label, kind]): [string, Reference] => [label, { label, kind, content: '' }]))
    })
    return () => h('div', { class: 'flex min-w-0 flex-col gap-2 text-xs leading-5 wrap-anywhere' }, renderBlocks(blocks.value, label => references.value.get(label)))
  },
})
</script>
