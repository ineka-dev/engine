<script setup lang="ts">
import { PhGithubLogo, PhList, PhMagnifyingGlass, PhMoon, PhSun, PhX } from '@phosphor-icons/vue'
import { useRoute, withBase } from 'vitepress'
import { computed, onMounted, ref } from 'vue'
import Logo from './Logo.vue'
import SearchPalette from './SearchPalette.vue'
import { isDark, toggleTheme } from './theme'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Kbd } from './ui/kbd'
import { Tooltip } from './ui/tooltip'

defineProps<{ hasMenu: boolean }>()
const isMenuOpen = defineModel<boolean>('menu', { required: true })

const route = useRoute()
const links = [
  { text: 'Guides', link: '/guide/', start: '/guide/' },
  { text: 'Playground', link: '/playground.html', start: '/playground' },
  { text: 'API', link: '/api/', start: '/api/' },
]
const isCurrent = (start: string): boolean => route.path.startsWith(withBase(start))

const isSearching = ref(false)
const query = ref('')
const isMac = ref(false)
onMounted(() => isMac.value = /Mac|iPhone|iPad/.test(navigator.userAgent))
const keys = computed(() => isMac.value ? ['⌘', 'K'] : ['Ctrl', 'K'])

function search(text = ''): void {
  query.value = text
  isSearching.value = true
}

/** The field only opens the palette, with the letter that was typed. */
function onKey(event: KeyboardEvent): void {
  const isLetter = event.key.length === 1 && event.key !== ' ' && !event.metaKey && !event.ctrlKey && !event.altKey
  if (!isLetter && !['Enter', ' ', 'ArrowDown'].includes(event.key))
    return
  event.preventDefault()
  search(isLetter ? event.key : '')
}
</script>

<template>
  <header class="sticky top-0 z-30 h-12 border-b border-line bg-page">
    <div class="flex h-full items-center gap-2 px-3 md:gap-3 md:px-5">
      <Button
        v-if="hasMenu" class="md:hidden" variant="ghost" size="sm" square muted
        :aria-label="isMenuOpen ? 'Close the menu' : 'Open the menu'" :aria-expanded="isMenuOpen" aria-controls="site-menu"
        @click="isMenuOpen = !isMenuOpen"
      >
        <template #icon>
          <PhX v-if="isMenuOpen" data-slot="icon" weight="bold" /><PhList v-else data-slot="icon" weight="bold" />
        </template>
      </Button>
      <a :href="withBase('/')" class="flex shrink-0 items-center gap-2 rounded-control text-ink no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
        <Logo class="h-5" /><span class="text-lg font-semibold tracking-tight max-sm:sr-only">Ineka</span>
      </a>
      <nav aria-label="Main" class="flex min-w-0 items-center overflow-x-auto [scrollbar-width:none] sm:gap-1 md:ps-3">
        <a
          v-for="item in links" :key="item.link" :href="withBase(item.link)" :aria-current="isCurrent(item.start) ? 'true' : undefined"
          class="shrink-0 rounded-control px-1.5 py-1 text-sm sm:px-2 font-medium text-ink-2 no-underline hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent aria-[current=true]:text-ink"
        >{{ item.text }}</a>
      </nav>

      <div class="ms-auto flex shrink-0 items-center gap-1 md:gap-2">
        <span class="relative hidden w-52 items-center md:flex lg:w-64">
          <PhMagnifyingGlass class="pointer-events-none absolute start-2.5 z-1 size-3.5 text-ink-3" weight="bold" aria-hidden="true" />
          <Input
            size="sm" readonly class="h-7 cursor-default ps-8 pe-16" placeholder="Search" aria-label="Search the docs" aria-haspopup="dialog"
            @click="search()" @keydown="onKey"
          />
          <Kbd :keys="keys" class="pointer-events-none absolute end-1.5" aria-hidden="true" />
        </span>
        <Button class="md:hidden" variant="ghost" size="sm" square muted aria-label="Search the docs" aria-haspopup="dialog" @click="search()">
          <template #icon>
            <PhMagnifyingGlass data-slot="icon" weight="bold" />
          </template>
        </Button>
        <Tooltip :content="isDark ? 'Light theme' : 'Dark theme'">
          <Button variant="ghost" size="sm" square muted :swapped="isDark" :aria-label="isDark ? 'Use the light theme' : 'Use the dark theme'" @click="toggleTheme">
            <template #icon>
              <PhMoon data-slot="icon" weight="bold" /><PhSun data-slot="icon" weight="bold" />
            </template>
          </Button>
        </Tooltip>
        <a
          href="https://github.com/ineka-dev/engine" aria-label="Ineka on GitHub"
          class="inline-flex size-7 items-center justify-center rounded-control text-ink-3 hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
        ><PhGithubLogo class="size-4" weight="bold" /></a>
      </div>
    </div>
    <SearchPalette v-model:open="isSearching" :query="query" />
  </header>
</template>
