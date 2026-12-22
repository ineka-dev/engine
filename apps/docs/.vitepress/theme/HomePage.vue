<script setup lang="ts">
import { Content, withBase } from 'vitepress'
import { onMounted, ref } from 'vue'
import LiveCode from './home/LiveCode.vue'
import PartsBox from './home/PartsBox.vue'
import { button } from './ui/button/button.recipe'

const LINK = 'no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const main = button({ variant: 'primary', size: 'lg' })
const other = button({ variant: 'outline', size: 'lg' })

const game = ref('')
const hasEditor = ref(false)
onMounted(() => {
  // On a phone, the windows of the editor would hide the game.
  hasEditor.value = matchMedia('(min-width: 768px) and (pointer: fine)').matches
  game.value = withBase(`/play.html?name=breakout${hasEditor.value ? '&editor' : `&touch=${encodeURIComponent('ArrowLeft ArrowRight Space')}`}`)
})
</script>

<template>
  <main class="mx-auto max-w-[70rem] px-4 pt-12 pb-20 md:px-8 md:pt-16">
    <header class="max-w-[42rem]">
      <h1 class="text-3xl font-semibold tracking-tight text-balance text-ink md:text-4xl">
        Make 2D games in TypeScript, and edit them while they run
      </h1>
      <p class="mt-4 text-lg leading-relaxed text-pretty text-ink-2">
        Ineka is a small engine for the browser. Start with 8.5 kB, and add a package when your game needs it.
      </p>
      <div class="mt-6 flex flex-wrap gap-3">
        <a :href="withBase('/guide/tutorial.html')" data-slot="button" :class="main.base({ class: LINK })"><span data-slot="button-label" :class="main.label()">Build your first game</span></a>
        <a :href="withBase('/playground.html')" data-slot="button" :class="other.base({ class: LINK })"><span data-slot="button-label" :class="other.label()">Open the playground</span></a>
      </div>
    </header>

    <figure class="mt-10 overflow-hidden rounded-card bg-surface shadow-card">
      <iframe v-if="game" :src="game" title="A Breakout made with Ineka, with the editor open" :class="hasEditor ? 'aspect-[16/10]' : 'aspect-video'" class="block w-full bg-[#f4f5f7]" />
      <div v-else class="aspect-video w-full bg-[#f4f5f7] md:pointer-fine:aspect-[16/10]" />
      <figcaption class="border-t border-line px-4 py-3 text-sm text-ink-2">
        Arrows move, Space launches<span class="hidden pointer-fine:md:inline">. Click a brick to change it: the editor is part of the running game</span>.
      </figcaption>
    </figure>

    <section class="mt-16" aria-labelledby="change">
      <h2 id="change" class="text-lg font-semibold tracking-tight text-ink">
        Change the code, keep playing
      </h2>
      <p class="mt-1 text-sm text-ink-2">
        Drag an underlined number, or write. Click in the game to push the balls.
      </p>
      <LiveCode name="physics" class="mt-6" />
    </section>

    <section class="mt-16" aria-labelledby="packages">
      <h2 id="packages" class="text-lg font-semibold tracking-tight text-ink">
        Take what you need
      </h2>
      <p class="mt-1 text-sm text-ink-2">
        Each feature is a package. Turn one on to see what it adds, and what it weighs.
      </p>
      <PartsBox class="mt-6" />
    </section>

    <Content class="prose home mt-16" />

    <footer class="mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm text-ink-2">
      <span>MIT license. A passion project, still young.</span>
      <a href="https://github.com/ineka-dev/engine" class="font-medium text-ink underline decoration-line-strong underline-offset-4">Read the source</a>
    </footer>
  </main>
</template>

<style>
/* A few sentences on one side, the code on the other. */
.prose.home { max-width: none; }
.home .side { display: grid; gap: 1rem 3rem; align-items: center; margin-bottom: 3rem; }
.home .side > :first-child :is(h2, p) { margin-top: 0; }
.home .side h2 { font-size: 16px; }
.home .side p { font-size: 14px; }
.home .side div[class*="language-"] { margin: 0; min-width: 0; }
@media (min-width: 60rem) { .home .side { grid-template-columns: 20rem minmax(0, 1fr); } }
</style>
