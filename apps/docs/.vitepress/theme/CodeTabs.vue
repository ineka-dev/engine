<script setup lang="ts">
import { computed } from 'vue'
import { Tabs } from './ui/tabs'

const props = defineProps<{ labels: string }>()
const items = computed(() => props.labels.split('|').map((label, index) => ({ value: String(index), label })))
</script>

<template>
  <Tabs class="code-tabs my-5" variant="pill" size="sm" :items="items" aria-label="Versions of this code">
    <template #panel="{ item }">
      <slot :name="`tab-${item.value}`" />
    </template>
  </Tabs>
</template>

<style>
.prose .code-tabs div[class*="language-"] { margin: 0.5rem 0 0; }
</style>
