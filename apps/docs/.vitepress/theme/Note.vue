<script setup lang="ts">
import { computed } from 'vue'
import { Alert } from './ui/alert'

const props = defineProps<{ kind: string, title?: string }>()
const tone = computed(() => ({ tip: 'accent', warning: 'orange', danger: 'red' } as const)[props.kind] ?? 'neutral')
</script>

<template>
  <!-- It is part of the text: a screen reader does not announce it when the page opens. -->
  <Alert :tone="tone" :title="title || undefined" role="none" class="note my-5 text-[14px] leading-6">
    <slot />
  </Alert>
</template>

<style>
.prose .note p { margin: 0; }
.prose .note p + p, .prose .note :is(ul, ol) { margin: 0.4rem 0 0; }
</style>
