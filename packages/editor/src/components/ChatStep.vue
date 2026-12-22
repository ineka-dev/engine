<script setup lang="ts">
import type { ChatStep } from '../lib/chat-rows'
import { PhCheck, PhX } from '@phosphor-icons/vue'
import { Collapsible } from './ui/collapsible'
import { Spinner } from './ui/spinner'

/** Something an agent did, on a line. What it was given is there on demand. */
defineProps<{ step: ChatStep }>()
</script>

<template>
  <Collapsible variant="inline" caret="none" :disabled="!step.detail" trigger-class="py-0.5 text-xs font-normal data-disabled:opacity-100">
    <template #label>
      <span class="flex items-center gap-1.5" :title="step.title">
        <Spinner v-if="step.status === 'running'" decorative class="size-3 shrink-0" />
        <component :is="step.status === 'failed' ? PhX : PhCheck" v-else data-slot="icon" weight="bold" class="size-3 shrink-0" :class="step.status === 'failed' ? 'text-red' : 'text-ink-3'" aria-hidden="true" />
        <span class="min-w-0 truncate">{{ step.title }}</span>
        <span v-if="step.status !== 'done'" class="sr-only">{{ step.status }}</span>
      </span>
    </template>
    <pre class="my-1 max-h-40 overflow-auto rounded-chip bg-inset px-2 py-1.5 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap" tabindex="0">{{ step.detail }}</pre>
  </Collapsible>
</template>
