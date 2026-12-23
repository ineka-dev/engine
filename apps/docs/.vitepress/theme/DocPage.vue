<script setup lang="ts">
import type { NavGroup } from '../nav'
import { PhArrowLeft, PhArrowRight, PhCheck, PhCopy } from '@phosphor-icons/vue'
import { Content, onContentUpdated, useData, useRoute, withBase } from 'vitepress'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { Button } from './ui/button'

const { theme, page } = useData<{ guides: NavGroup[] }>()
const route = useRoute()

const isGuide = computed(() => page.value.relativePath.startsWith('guide/'))
const source = computed(() => `https://github.com/ineka-dev/engine/edit/main/apps/docs/${page.value.relativePath}`)

const position = computed(() => {
  const all = theme.value.guides.flatMap(group => group.items.map(item => ({ ...item, group: group.text })))
  const path = `/${page.value.relativePath.replace(/(?:index)?\.md$/, '')}`
  const index = all.findIndex(({ link }) => link === path)
  return { group: all[index]?.group, previous: index > 0 ? all[index - 1] : undefined, next: index < 0 ? undefined : all[index + 1] }
})
const href = (link: string): string => withBase(link.endsWith('/') ? link : `${link}.html`)

/** The page for an AI tool, at the same address with `.md`. */
const markdown = computed(() => withBase(`/${page.value.relativePath}`))
const isCopied = ref(false)
async function copyPage(): Promise<void> {
  const response = await fetch(markdown.value)
  if (!response.ok)
    return
  await navigator.clipboard.writeText(await response.text())
  isCopied.value = true
  setTimeout(() => isCopied.value = false, 2000)
}

interface Title { id: string, text: string, isSub: boolean }
const titles = shallowRef<Title[]>([])
const current = ref('')
const article = ref<HTMLElement>()

const getHeadings = (): HTMLElement[] => Array.from(article.value?.querySelectorAll<HTMLElement>('h2[id], h3[id]') ?? [])

function onScroll(): void {
  const headings = getHeadings()
  const isAtEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
  const last = isAtEnd ? headings.at(-1) : headings.findLast(heading => heading.getBoundingClientRect().top < 120)
  current.value = last?.id ?? ''
}

onContentUpdated(() => {
  titles.value = getHeadings().map(heading => ({
    id: heading.id,
    text: Array.from(heading.childNodes).filter(node => !(node instanceof HTMLAnchorElement && node.classList.contains('header-anchor'))).map(node => node.textContent).join('').trim(),
    isSub: heading.tagName === 'H3',
  }))
  onScroll()
})
onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <main class="min-w-0 xl:pe-64">
    <div class="mx-auto max-w-[50rem] px-4 pt-8 pb-20 md:px-8 md:pt-10">
      <div class="mb-1.5 flex min-h-7 items-center justify-between gap-4 text-sm text-ink-2">
        <span>{{ position.group }}</span>
        <Button variant="ghost" size="sm" muted :swapped="isCopied" @click="copyPage">
          <template #icon>
            <PhCheck v-if="isCopied" weight="bold" aria-hidden="true" />
            <PhCopy v-else aria-hidden="true" />
          </template>
          {{ isCopied ? 'Copied' : 'Copy as Markdown' }}
        </Button>
      </div>
      <article ref="article" class="prose">
        <Content :key="route.path" />
      </article>

      <template v-if="isGuide">
        <nav aria-label="Previous and next page" class="mt-14 grid gap-3 sm:grid-cols-2">
          <a
            v-if="position.previous" :href="href(position.previous.link)"
            class="group flex items-center gap-3 rounded-card bg-surface px-4 py-3 text-ink no-underline shadow-card motion-colors-fast hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <PhArrowLeft class="size-4 shrink-0 text-ink-3" weight="bold" aria-hidden="true" />
            <span class="min-w-0"><span class="block text-xs text-ink-2">Previous</span><span class="block text-sm font-medium">{{ position.previous.text }}</span></span>
          </a>
          <a
            v-if="position.next" :href="href(position.next.link)"
            class="group flex items-center justify-end gap-3 rounded-card bg-surface px-4 py-3 text-end text-ink no-underline shadow-card motion-colors-fast hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:col-start-2"
          >
            <span class="min-w-0"><span class="block text-xs text-ink-2">Next</span><span class="block text-sm font-medium">{{ position.next.text }}</span></span>
            <PhArrowRight class="size-4 shrink-0 text-ink-3" weight="bold" aria-hidden="true" />
          </a>
        </nav>
        <p class="mt-6 text-sm text-ink-2">
          Something wrong or unclear? <a :href="source" class="font-medium text-ink underline decoration-line-strong underline-offset-4">Edit this page</a>
        </p>
      </template>
      <p class="mt-2 text-sm text-ink-2" :class="{ 'mt-10': !isGuide }">
        For AI tools: <a :href="markdown" class="font-medium text-ink underline decoration-line-strong underline-offset-4">this page as Markdown</a>, and <a :href="withBase('/llms.txt')" class="font-medium text-ink underline decoration-line-strong underline-offset-4">llms.txt</a>
      </p>
    </div>

    <nav v-if="titles.length > 1" aria-label="On this page" class="fixed end-0 top-12 bottom-0 hidden w-64 overflow-y-auto overscroll-contain px-6 pt-10 pb-10 xl:block">
      <p class="mb-2 text-xs font-semibold text-ink">
        On this page
      </p>
      <a
        v-for="title in titles" :key="title.id" :href="`#${title.id}`" :aria-current="title.id === current ? 'location' : undefined" :class="title.isSub ? 'ps-3' : ''"
        class="block rounded-control py-1 text-sm leading-5 text-ink-2 no-underline hover:text-ink focus-visible:outline-2 focus-visible:outline-accent aria-[current=location]:text-ink"
      >{{ title.text }}</a>
    </nav>
  </main>
</template>
