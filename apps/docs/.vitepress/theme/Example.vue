<script setup lang="ts">
import { PhArrowClockwise, PhArrowSquareOut, PhWrench } from '@phosphor-icons/vue'
import { withBase } from 'vitepress'
import { computed, ref } from 'vue'
import { Button } from './ui/button'
import { Tooltip } from './ui/tooltip'

const props = withDefaults(defineProps<{
  name: string
  /** What to press, under the game. */
  keys?: string
  /** A change to try in the code. */
  try?: string
  /** The keys that a phone shows as buttons, by `KeyboardEvent.code`: "ArrowLeft ArrowRight Space". */
  touch?: string
  /** For the plugin that reads the code: see plugins/examples.ts. */
  code?: string
  lines?: string
  region?: string
}>(), { keys: '', try: '', touch: '', code: '', lines: '', region: '' })

const frame = ref<HTMLIFrameElement>()
const run = ref(0)
const url = computed(() => withBase(`/play.html?name=${encodeURIComponent(props.name)}${props.touch ? `&touch=${encodeURIComponent(props.touch)}` : ''}`))

function openEditor(): void {
  frame.value?.contentWindow?.postMessage('open-editor', location.origin)
  frame.value?.focus()
}
</script>

<template>
  <figure class="example my-5 overflow-hidden rounded-card bg-surface shadow-card">
    <!-- In a page of its own: its keys, its sounds and its errors stay there. -->
    <iframe :key="run" ref="frame" :src="url" :title="`Example: ${name.replaceAll('-', ' ')}`" loading="lazy" class="block aspect-video w-full bg-[#10141c]" />
    <figcaption class="flex min-h-10 items-center gap-1 border-t border-line px-2 ps-3">
      <span class="min-w-0 flex-1 py-1.5 text-sm text-ink-2">{{ keys }}</span>
      <Tooltip content="Restart">
        <Button variant="ghost" size="sm" square muted aria-label="Restart the example" @click="run++">
          <template #icon>
            <PhArrowClockwise data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
      <Tooltip content="Open the editor in the game">
        <Button variant="ghost" size="sm" square muted aria-label="Open the editor in the game" @click="openEditor">
          <template #icon>
            <PhWrench data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
      <Tooltip content="Open in a new tab">
        <a :href="url" target="_blank" rel="noopener" data-plain aria-label="Open the example in a new tab" class="inline-flex size-7 items-center justify-center rounded-control text-ink-3 hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent">
          <PhArrowSquareOut class="size-[15px]" weight="bold" aria-hidden="true" />
        </a>
      </Tooltip>
    </figcaption>
    <div v-if="$slots.default" class="example-code max-h-[30rem] overflow-auto border-t border-line">
      <slot />
    </div>
  </figure>
</template>

<style>
/* The code is part of the same card. */
.prose .example-code div[class*="language-"] { margin: 0; box-shadow: none; border-radius: 0; }
</style>
