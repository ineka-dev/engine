<script setup lang="ts">
import type { ChatReference } from '@ineka/agent/protocol'
import { computed, onBeforeUnmount } from 'vue'
import { findSentNodes } from '../lib/references'
import { useSession } from '../session'
import { Chip } from './ui/chip'

/** Something of the game in a message. Nodes show in the game when they are pointed at, and a click selects them. */
const props = defineProps<{ reference: ChatReference }>()

const NODE_KINDS = new Set(['node', 'value', 'trait'])
const MAX_TITLE = 600

const { chat, hovered, select } = useSession()

const text = computed(() => props.reference.label.slice(1))
/** What it was when the message was sent. */
const title = computed(() => {
  const { content } = props.reference
  return content.length > MAX_TITLE ? `${content.slice(0, MAX_TITLE)}…` : content || undefined
})

let isHovered = false

function hover(): void {
  isHovered = true
  hovered.value = findSentNodes(props.reference, chat.getSource())
}

function leave(): void {
  if (isHovered)
    hovered.value = []
  isHovered = false
}
onBeforeUnmount(leave)

function open(): void {
  const nodes = findSentNodes(props.reference, chat.getSource())
  if (nodes.length > 0)
    select(nodes)
}
</script>

<template>
  <button
    v-if="NODE_KINDS.has(reference.kind)"
    type="button"
    class="cursor-pointer rounded-chip"
    :aria-label="`Select ${text}`"
    :title="title"
    @click="open"
    @pointerenter="hover"
    @pointerleave="leave"
    @focus="hover"
    @blur="leave"
  >
    <Chip tone="accent">
      {{ text }}
    </Chip>
  </button>
  <Chip v-else :title="title">
    {{ text }}
  </Chip>
</template>
