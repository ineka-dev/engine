<script setup lang="ts">
import type { ChatEntry } from '@ineka/agent/protocol'
import { computed } from 'vue'
import { splitReferences } from '../lib/references'
import ChatReference from './ChatReference.vue'

/** A message of the developer. What it points at leads back to the game. */
const props = defineProps<{ entry: Extract<ChatEntry, { kind: 'user' }> }>()

const parts = computed(() => splitReferences(props.entry.text, label => props.entry.references.find(other => other.label === label)))
</script>

<template>
  <div class="ms-6 self-end rounded-card bg-hover-2 px-2.5 py-1.5 text-xs leading-5 wrap-anywhere whitespace-pre-wrap">
    <template v-for="(part, index) in parts" :key="index">
      <template v-if="typeof part === 'string'">
        {{ part }}
      </template>
      <ChatReference v-else :reference="part" />
    </template>
    <span v-if="entry.imageCount > 0" class="block text-ink-2">{{ entry.imageCount === 1 ? 'With a picture of the game' : `With ${entry.imageCount} pictures of the game` }}</span>
  </div>
</template>
