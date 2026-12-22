<script setup lang="ts">
import { PhArrowRight } from '@phosphor-icons/vue'
import { Content, withBase } from 'vitepress'
import { onMounted, ref } from 'vue'

const PACKAGES = [
  { name: 'engine', guide: 'concepts', size: '8.5', text: 'Nodes, traits, systems and the game loop' },
  { name: 'pixi', guide: 'rendering', size: '5.0', text: 'Shapes, sprites, texts and animations, with PixiJS' },
  { name: 'collision', guide: 'collision', size: '7.6', text: 'What touches what, rays, and characters that slide along walls' },
  { name: 'scene', guide: 'scenes', size: '4.2', text: 'Levels, prefabs and saved games' },
  { name: 'physics', guide: 'physics', size: '3.5', text: 'Speed, gravity, pushes and bounces' },
  { name: 'tween', guide: 'tween', size: '3.1', text: 'Any number, animated over time' },
  { name: 'actions', guide: 'input#actions', size: '2.5', text: 'Jump instead of Space, on keys that players can change' },
  { name: 'pointer', guide: 'input', size: '2.4', text: 'Mouse, touch and pens' },
  { name: 'assets', guide: 'assets', size: '2.3', text: 'Images and sounds, loaded by name' },
  { name: 'gamepad', guide: 'input', size: '1.8', text: 'Controllers, sticks and rumble' },
  { name: 'camera', guide: 'camera', size: '1.7', text: 'Follow, zoom and shake' },
  { name: 'keyboard', guide: 'input', size: '1.6', text: 'Keys, on any layout' },
]

const game = ref('')
const hasEditor = ref(false)
onMounted(() => {
  // On a phone, the windows of the editor would hide the game.
  hasEditor.value = matchMedia('(min-width: 768px) and (pointer: fine)').matches
  const query = hasEditor.value ? '&editor' : `&touch=${encodeURIComponent('ArrowLeft ArrowRight Space')}`
  game.value = withBase(`/play.html?name=breakout-6${query}`)
})
const guideLink = (guide: string): string => {
  const [page, anchor] = guide.split('#')
  return withBase(`/guide/${page}.html${anchor ? `#${anchor}` : ''}`)
}
</script>

<template>
  <main class="mx-auto max-w-[62rem] px-4 pb-24 md:px-8">
    <header class="grid gap-x-12 gap-y-5 pt-12 pb-8 md:grid-cols-[1fr_20rem] md:items-end md:pt-14">
      <h1 class="text-[2.25rem] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-ink md:text-[3.25rem]">
        Make 2D games in TypeScript, and edit them while they run
      </h1>
      <div>
        <p class="text-[15px] leading-6 text-ink-2">
          Ineka is a small engine for the browser. Start with 8.5 kB, and add a package when your game needs it.
        </p>
        <div class="mt-4 flex flex-wrap gap-2">
          <a :href="withBase('/guide/tutorial.html')" class="inline-flex h-9 items-center gap-2 rounded-control bg-ink px-4 text-sm font-medium text-on-ink no-underline hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Build your first game <PhArrowRight class="size-3.5" weight="bold" aria-hidden="true" />
          </a>
          <a :href="withBase('/guide/installation.html')" class="inline-flex h-9 items-center rounded-control bg-surface px-4 text-sm font-medium text-ink no-underline shadow-btn hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Install
          </a>
        </div>
      </div>
    </header>

    <figure class="overflow-hidden rounded-card bg-surface shadow-raised">
      <iframe v-if="game" :src="game" title="A Breakout made with Ineka, with the editor open" :class="hasEditor ? 'aspect-[16/10]' : 'aspect-video'" class="block w-full bg-[#10141c]" />
      <div v-else class="aspect-video w-full md:pointer-fine:aspect-[16/10] bg-[#10141c]" />
      <figcaption class="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line px-4 py-2.5 text-sm text-ink-2">
        <span>Click in the game. Arrows move, Space launches<span class="hidden pointer-fine:md:inline">. Then click a brick, and change its color</span>.</span>
        <a :href="withBase('/guide/tutorial.html')" class="font-medium text-ink underline decoration-line-strong underline-offset-4">175 lines, step by step</a>
      </figcaption>
    </figure>

    <Content class="prose home mt-20 md:mt-28" />

    <section aria-labelledby="packages" class="mt-20 md:mt-28">
      <h2 id="packages" class="text-2xl font-semibold tracking-tight text-ink">
        Take what you need
      </h2>
      <p class="mt-2 max-w-[38rem] text-[15px] leading-6 text-ink-2">
        Sizes are in kB, compressed. PixiJS comes on top: 148 kB in the game above.
      </p>
      <ul class="mt-6 grid border-t border-line md:grid-cols-2 md:gap-x-12">
        <li v-for="item in PACKAGES" :key="item.name" class="border-b border-line">
          <a :href="guideLink(item.guide)" class="grid grid-cols-[6rem_1fr_2.5rem] items-baseline gap-3 py-3 text-sm no-underline hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
            <span class="font-medium text-ink">{{ item.name }}</span>
            <span class="text-ink-2">{{ item.text }}</span>
            <span class="text-end text-ink-2 tabular-nums">{{ item.size }}</span>
          </a>
        </li>
      </ul>
      <p class="mt-5 text-sm text-ink-2">
        Your players never download the <a :href="withBase('/guide/editor.html')" class="font-medium text-ink underline decoration-line-strong underline-offset-4">editor</a>,
        the <a :href="withBase('/guide/testing.html')" class="font-medium text-ink underline decoration-line-strong underline-offset-4">test tools</a>
        or the <a :href="withBase('/guide/agents.html')" class="font-medium text-ink underline decoration-line-strong underline-offset-4">agent tools</a>.
      </p>
    </section>

    <footer class="mt-24 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm text-ink-2">
      <span>MIT license. A passion project, still young.</span>
      <a href="https://github.com/ineka-dev/engine" class="font-medium text-ink underline decoration-line-strong underline-offset-4">Read the source</a>
    </footer>
  </main>
</template>

<style>
/* A few sentences on one side, the code on the other. */
.prose.home { max-width: none; }
.home .side { display: grid; gap: 1rem 3rem; align-items: center; margin-bottom: 4rem; }
.home .side > :first-child :is(h2, p) { margin-top: 0; }
.home .side div[class*="language-"] { margin: 0; min-width: 0; }
@media (min-width: 60rem) { .home .side { grid-template-columns: 20rem minmax(0, 1fr); } }
</style>
