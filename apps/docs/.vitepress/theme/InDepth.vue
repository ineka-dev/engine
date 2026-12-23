<script setup lang="ts">
import { PhCaretRight } from '@phosphor-icons/vue'
import { onMounted, ref } from 'vue'
import { isDeep, readDepth } from './depth'

/** What an experienced developer wants to know, and what a beginner can skip. */
defineProps<{ title: string }>()

const details = ref<HTMLDetailsElement>()
onMounted(readDepth)
</script>

<template>
  <details ref="details" class="in-depth group my-6 rounded-card bg-surface shadow-card" :open="isDeep || undefined">
    <summary class="flex cursor-pointer list-none items-center gap-2.5 rounded-card px-4 py-3 text-sm text-ink hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
      <PhCaretRight class="size-3.5 shrink-0 text-ink-3 transition-transform group-open:rotate-90" weight="bold" aria-hidden="true" />
      <span><span class="text-ink-2">In depth: </span><strong>{{ title }}</strong></span>
    </summary>
    <div class="border-t border-line px-4 pt-0.5 pb-1">
      <slot />
    </div>
  </details>
</template>

<style>
.prose .in-depth div[class*="language-"] { background: var(--fndn-page); box-shadow: none; }
.prose .in-depth table { box-shadow: none; background: var(--fndn-page); }
</style>
