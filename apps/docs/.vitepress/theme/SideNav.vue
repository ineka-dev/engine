<script setup lang="ts">
import type { NavGroup } from '../nav'
import { useData, useRoute, withBase } from 'vitepress'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { glide, glideLayer } from './ui/lib/glide'
import { tv } from './ui/lib/tv'

const isOpen = defineModel<boolean>('open', { required: true })

const { theme } = useData<{ guides: NavGroup[], api: NavGroup[] }>()
const route = useRoute()
const groups = computed(() => route.path.startsWith(withBase('/api/')) ? theme.value.api : theme.value.guides)

const clean = (path: string): string => path.replace(/(?:index)?\.html$/, '').replace(/\/index$/, '/')
/** In the API, a function belongs to the page of its package. */
const current = computed(() => {
  const path = clean(route.path)
  const links = groups.value.flatMap(({ items }) => items).map(({ link }) => link)
  return links.filter(link => withBase(link) === path || (link.endsWith('/src/') && path.startsWith(withBase(link)))).at(-1)
})
const href = (link: string): string => withBase(link.endsWith('/') ? link : `${link}.html`)

const highlight = tv({ base: glideLayer })
const pane = ref<HTMLElement>()
const list = ref<HTMLElement>()
const layer = ref<HTMLElement>()
let stopGlide: (() => void) | undefined
onMounted(() => stopGlide = glide(list.value!, layer.value!, { rows: 'a[data-row]', follow: 'hover' }))
onBeforeUnmount(() => stopGlide?.())

/** Only when it is out of sight: a click never moves the list. */
watch(current, async () => {
  await nextTick()
  const row = list.value?.querySelector('[aria-current="page"]')
  if (!row || !pane.value)
    return
  const [box, area] = [row.getBoundingClientRect(), pane.value.getBoundingClientRect()]
  if (box.top < area.top || box.bottom > area.bottom)
    pane.value.scrollTop += box.top - area.top - area.height / 3
}, { immediate: true, flush: 'post' })

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape')
    isOpen.value = false
}
</script>

<template>
  <nav
    id="site-menu" ref="pane" aria-label="Pages" :class="isOpen ? 'fixed inset-x-0 top-12 bottom-0 z-20 block' : 'hidden'"
    class="overflow-y-auto overscroll-contain bg-page [scrollbar-gutter:stable] md:sticky md:top-12 md:z-auto md:block md:h-[calc(100dvh-3rem)] md:border-e md:border-line"
    @keydown="onKey"
  >
    <div ref="list" class="relative isolate mx-3 pt-3 pb-8">
      <span ref="layer" aria-hidden="true" :class="highlight({ class: 'rounded-control bg-hover invisible [@media(hover:hover)_and_(pointer:fine)]:visible' })" />
      <div v-for="group in groups" :key="group.text" role="group" :aria-label="group.text" class="mt-4 first-of-type:mt-1">
        <div class="relative z-1 px-2 pb-1 text-xs font-semibold text-ink" aria-hidden="true">
          {{ group.text }}
        </div>
        <a
          v-for="item in group.items" :key="item.link" data-row :href="href(item.link)" :aria-current="item.link === current ? 'page' : undefined"
          class="relative z-1 mb-px flex min-h-7 items-center rounded-control px-2 py-1 text-sm font-medium text-ink-2 no-underline hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent max-md:min-h-9 aria-[current=page]:bg-hover-2 aria-[current=page]:text-ink"
        >{{ item.text }}</a>
      </div>
    </div>
  </nav>
</template>
