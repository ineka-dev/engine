<script setup lang="ts">
import { withBase } from 'vitepress'
import { onMounted, ref } from 'vue'
import { PACKAGES } from '../nav'
import LiveCode from './home/LiveCode.vue'
import { button } from './ui/button/button.recipe'

const LINK = 'no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const main = button({ variant: 'primary', size: 'lg' })
const other = button({ variant: 'outline', size: 'lg' })

/** The pictures are in public/examples. They have no background, for both themes. */
const EXAMPLES = [
  { name: 'platformer', title: 'Platformer', text: 'Run, jump and land on enemies.', guide: 'platformer' },
  { name: 'shooting', title: 'Shooter', text: 'Bullets, enemies and a spawner.', guide: 'shooting' },
  { name: 'tank', title: '3D tank', text: 'Shadows and a turret that follows the pointer.', guide: 'three' },
  { name: 'collision', title: 'Top-down player', text: 'Slide along walls and pick up coins.', guide: 'movement' },
  { name: 'crowd', title: 'Crowd', text: 'Ninety enemies that chase you and spread out.', guide: 'queries' },
  { name: 'sprites', title: 'Pixel art', text: 'A character that runs and jumps.', guide: 'rendering' },
]
const getGuide = (guide: string): string => withBase(`/guide/${guide.replace(/(#|$)/, '.html$1')}`)

const game = ref('')
const hasEditor = ref(false)
onMounted(() => {
  // On a phone, the windows of the editor would hide the game.
  hasEditor.value = matchMedia('(min-width: 768px) and (pointer: fine)').matches
  game.value = withBase(`/play.html?name=breakout${hasEditor.value ? '&editor' : `&touch=${encodeURIComponent('ArrowLeft ArrowRight Space')}`}`)
})
</script>

<template>
  <main class="mx-auto max-w-[70rem] px-4 pt-12 pb-16 md:px-8 md:pt-16">
    <header class="max-w-[42rem]">
      <h1 class="text-3xl font-semibold tracking-tight text-balance text-ink md:text-4xl">
        A small 2D game engine for TypeScript
      </h1>
      <p class="mt-4 text-lg leading-relaxed text-pretty text-ink-2">
        Write your game in code, run it in the browser, and edit it while it runs. Start with 9.8 kB and add the packages you need.
      </p>
      <div class="mt-6 flex flex-wrap gap-3">
        <a :href="withBase('/guide/tutorial.html')" data-slot="button" :class="main.base({ class: LINK })"><span data-slot="button-label" :class="main.label()">Get started</span></a>
        <a :href="withBase('/playground.html')" data-slot="button" :class="other.base({ class: LINK })"><span data-slot="button-label" :class="other.label()">Open the playground</span></a>
      </div>
    </header>

    <figure class="mt-12 overflow-hidden rounded-card bg-surface shadow-card">
      <figcaption class="flex min-h-11 items-center border-b border-line px-4 py-2 text-sm text-ink-2">
        <span>Arrows move, Space launches<span class="hidden pointer-fine:md:inline">. Click a brick to edit it</span>.</span>
      </figcaption>
      <iframe v-if="game" :src="game" title="A Breakout made with Ineka, with the editor open" :class="hasEditor ? 'aspect-[16/10]' : 'aspect-video'" class="block w-full bg-surface" />
      <div v-else class="aspect-video w-full bg-surface md:pointer-fine:aspect-[16/10]" />
    </figure>

    <section class="mt-16" aria-labelledby="examples">
      <h2 id="examples" class="text-lg font-semibold tracking-tight text-ink">
        Examples
      </h2>
      <p class="mt-1 text-sm text-ink-2">
        Play each one in its guide, and change its code there.
      </p>
      <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <a
          v-for="example in EXAMPLES" :key="example.name" :href="getGuide(example.guide)"
          class="group overflow-hidden rounded-card bg-surface text-ink no-underline shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <img :src="withBase(`/examples/${example.name}.webp`)" alt="" width="960" height="540" loading="lazy" class="block aspect-video w-full border-b border-line">
          <span class="block px-4 py-3 motion-colors-fast group-hover:bg-hover">
            <span class="block text-sm font-medium">{{ example.title }}</span>
            <span class="mt-0.5 block text-sm text-ink-2">{{ example.text }}</span>
          </span>
        </a>
      </div>
    </section>

    <section class="mt-16" aria-labelledby="change">
      <h2 id="change" class="text-lg font-semibold tracking-tight text-ink">
        Change the code while it runs
      </h2>
      <p class="mt-1 text-sm text-ink-2">
        Drag an underlined number, or type. Click the game to push the balls.
      </p>
      <LiveCode name="physics" class="mt-6" />
    </section>

    <section class="mt-16" aria-labelledby="packages">
      <h2 id="packages" class="text-lg font-semibold tracking-tight text-ink">
        Packages <span class="font-medium text-ink-2 tabular-nums">{{ PACKAGES.length }}</span>
      </h2>
      <p class="mt-1 text-sm text-ink-2">
        Your game downloads the ones you install. Sizes are compressed.
      </p>
      <ul class="mt-6 grid gap-px overflow-hidden rounded-card bg-line-soft shadow-card md:grid-cols-2">
        <li v-for="item in PACKAGES" :key="item.name" class="bg-surface last:md:odd:col-span-2">
          <a :href="getGuide(item.guide)" class="flex h-full items-baseline gap-3 px-4 py-2.5 text-sm text-ink no-underline motion-colors-fast hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
            <span class="w-20 shrink-0 font-medium">{{ item.name }}</span>
            <span class="min-w-0 flex-1 text-ink-2">{{ item.text }}</span>
            <span class="shrink-0 text-xs text-ink-2 tabular-nums">{{ item.size ? `${item.size} kB` : 'dev only' }}</span>
          </a>
        </li>
      </ul>
    </section>

    <footer class="mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm text-ink-2">
      <span>MIT license</span>
      <a href="https://github.com/ineka-dev/engine" class="font-medium text-ink underline decoration-line-strong underline-offset-4">GitHub</a>
    </footer>
  </main>
</template>
