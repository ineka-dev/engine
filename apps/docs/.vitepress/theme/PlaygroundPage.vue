<script setup lang="ts">
import type { ExampleInfo } from './examples'
import { PhArrowClockwise, PhArrowCounterClockwise, PhCaretDown, PhCheck, PhLinkSimple, PhPlay, PhWrench } from '@phosphor-icons/vue'
import { withBase } from 'vitepress'
import { computed, defineAsyncComponent, onMounted, ref, shallowRef, watch } from 'vue'
import { data as examples } from './examples.data'
import { useGameFrame } from './play/game-frame'
import { decodeCode, encodeCode } from './play/share'
import { readSource } from './play/source'
import { Button } from './ui/button'
import { CommandPalette } from './ui/command-palette'
import { Tooltip } from './ui/tooltip'

const CodeEditor = defineAsyncComponent(() => import('./play/CodeEditor.vue'))
const DRAFT = 'ineka-playground'
const START = 'physics'

const frame = ref<HTMLIFrameElement>()
const { error, run, runSoon, openEditor } = useGameFrame(frame)
const code = ref('')
const original = ref('')
const example = shallowRef<ExampleInfo>()
/** Code from a link is somebody else's: it runs when the reader has seen it and says so. */
const isWaiting = ref(false)
const url = ref('')

const isPicking = ref(false)
const items = examples.map(({ name, title, guide }) => ({ value: name, label: title, group: 'Examples', description: guide }))

async function open(name: string): Promise<void> {
  example.value = examples.find(other => other.name === name) ?? examples.find(other => other.name === START)
  const source = await readSource(example.value!.name)
  isWaiting.value = false
  original.value = code.value = source.code
  history.replaceState(null, '', `?name=${example.value!.name}`)
  url.value ||= withBase(`/play.html${example.value!.touch ? `?touch=${encodeURIComponent(example.value!.touch)}` : ''}`)
  run(source.code)
}

onMounted(async () => {
  const shared = /^#code=(.+)$/.exec(location.hash)?.[1]
  if (shared) {
    try {
      original.value = code.value = await decodeCode(shared)
      isWaiting.value = true
      url.value = withBase('/play.html')
      return
    }
    catch {
      error.value = 'This link is not complete: its game cannot be read.'
    }
  }
  const name = new URLSearchParams(location.search).get('name') ?? START
  await open(name)
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as { name: string, code: string } | null
    if (draft?.name === example.value?.name && draft && draft.code !== original.value)
      code.value = draft.code
  }
  catch { /* Nothing was kept. */ }
})

watch(code, (value, last) => {
  if (!last || isWaiting.value)
    return
  runSoon(value)
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify({ name: example.value?.name, code: value }))
  }
  catch { /* A browser that keeps nothing. */ }
})

function start(): void {
  isWaiting.value = false
  run(code.value)
  frame.value?.focus()
}

const isShared = ref(false)
async function share(): Promise<void> {
  const link = `${location.origin}${location.pathname}#code=${await encodeCode(code.value)}`
  await navigator.clipboard.writeText(link)
  isShared.value = true
  setTimeout(() => isShared.value = false, 2000)
}

const title = computed(() => example.value?.title ?? (isWaiting.value ? 'A game from a link' : 'Your game'))
</script>

<template>
  <main class="flex flex-col md:h-[calc(100dvh-3rem)]">
    <h1 class="sr-only">
      Playground
    </h1>
    <div class="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 md:px-5">
      <Button variant="outline" size="sm" aria-haspopup="dialog" @click="isPicking = true">
        <span class="inline-flex items-center gap-1.5 whitespace-nowrap">{{ title }} <PhCaretDown class="size-3 text-ink-3" weight="bold" aria-hidden="true" /></span>
      </Button>
      <a v-if="example?.link" :href="withBase(example.link)" class="text-sm text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">Guide: {{ example.guide }}</a>
      <div class="ms-auto flex items-center gap-1">
        <Tooltip content="Undo all my changes">
          <Button variant="ghost" size="sm" square muted aria-label="Undo all my changes" :disabled="code === original" @click="code = original">
            <template #icon>
              <PhArrowCounterClockwise data-slot="icon" weight="bold" />
            </template>
          </Button>
        </Tooltip>
        <Button variant="outline" size="sm" :swapped="isShared" @click="share">
          <template #icon>
            <PhCheck v-if="isShared" data-slot="icon" weight="bold" /><PhLinkSimple v-else data-slot="icon" weight="bold" />
          </template>
          {{ isShared ? 'Link copied' : 'Copy a link' }}
        </Button>
      </div>
    </div>

    <div class="grid min-h-0 flex-1 md:grid-cols-2">
      <div class="order-2 h-[32rem] min-h-0 min-w-0 border-line md:order-1 md:h-auto md:border-e">
        <CodeEditor v-if="code" v-model="code" />
      </div>
      <div class="order-1 flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto p-3 md:order-2 md:p-5">
        <div class="shrink-0 overflow-hidden rounded-card bg-surface shadow-card">
          <div class="relative">
            <iframe v-if="url" ref="frame" :src="url" title="The game" class="block aspect-video w-full bg-[#1c1f2b]" />
            <div v-else class="aspect-video w-full bg-[#1c1f2b]" />
            <div v-if="isWaiting" class="absolute inset-0 grid place-content-center justify-items-center gap-3 bg-[#1c1f2b] p-4 text-center text-[#f3f0e8]">
              <p class="max-w-xs text-sm">
                This game comes from a link. Read its code before you run it.
              </p>
              <Button @click="start">
                <template #icon>
                  <PhPlay data-slot="icon" weight="fill" />
                </template>
                Run the game
              </Button>
            </div>
          </div>
          <div class="flex min-h-11 items-center gap-1 border-t border-line px-2 ps-4">
            <span class="min-w-0 flex-1 py-2 text-sm text-ink">{{ code === original ? example?.keys : error ? 'The last version that works is running' : 'Your version is running' }}</span>
            <Tooltip content="Restart">
              <Button variant="ghost" size="sm" square muted aria-label="Restart the game" @click="start">
                <template #icon>
                  <PhArrowClockwise data-slot="icon" weight="bold" />
                </template>
              </Button>
            </Tooltip>
            <Tooltip content="Open the editor of the engine in this game">
              <Button variant="ghost" size="sm" square muted aria-label="Open the editor of the engine in this game" @click="openEditor">
                <template #icon>
                  <PhWrench data-slot="icon" weight="bold" />
                </template>
              </Button>
            </Tooltip>
          </div>
        </div>
        <p v-if="error" role="alert" class="shrink-0 rounded-card bg-red-tint px-4 py-3 font-mono text-xs text-ink">
          {{ error }}
        </p>
      </div>
    </div>
    <CommandPalette
      v-model:open="isPicking" :items="items" :limit="80" title="Open an example" label="Search the examples" placeholder="Search the examples…"
      empty-title="Nothing found" empty-hint="Try “camera” or “crowd”." @select="open"
    />
  </main>
</template>
