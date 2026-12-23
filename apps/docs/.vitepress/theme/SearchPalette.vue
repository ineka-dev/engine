<script setup lang="ts">
import type { SearchEntry } from './search'
import { useRouter, withBase } from 'vitepress'
import { computed, shallowRef, watch } from 'vue'
import { CommandPalette } from './ui/command-palette'

defineProps<{ query: string }>()
const isOpen = defineModel<boolean>('open', { required: true })

const router = useRouter()
const entries = shallowRef<SearchEntry[]>([])
const recent = shallowRef<string[]>([])

// The text of all the guides: only for those who search.
watch(isOpen, async (open) => {
  if (open && entries.value.length === 0)
    entries.value = (await import('./search.data')).data
})

const items = computed(() => entries.value.map(({ link, title, page, text }) => ({
  value: link,
  label: title,
  group: page,
  keywords: [text],
})))

function onSelect(link: string): void {
  recent.value = [link, ...recent.value.filter(other => other !== link)].slice(0, 3)
  void router.go(withBase(link))
}
</script>

<template>
  <CommandPalette
    v-model:open="isOpen" :items="items" :recent="recent" recent-label="Recently opened" :default-query="query" :limit="9"
    title="Search the docs" label="Search the guides and the API" placeholder="Search the guides and the API…"
    empty-title="Nothing found" empty-hint="Try one word, such as “jump” or “camera”." @select="onSelect"
  />
</template>
