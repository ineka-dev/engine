<script setup lang="ts">
import { PhArrowClockwise, PhArrowSquareOut, PhPencilSimple, PhWrench } from '@phosphor-icons/vue'
import { withBase } from 'vitepress'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useGameFrame } from './play/game-frame'
import { readSource } from './play/source'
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

// The code editor is only for those who want to change something.
const CodeEditor = defineAsyncComponent(() => import('./play/CodeEditor.vue'))

const frame = ref<HTMLIFrameElement>()
const { error, run, runSoon, openEditor } = useGameFrame(frame)
const url = computed(() => withBase(`/play.html?name=${encodeURIComponent(props.name)}${props.touch ? `&touch=${encodeURIComponent(props.touch)}` : ''}`))
const playground = computed(() => withBase(`/playground.html?name=${encodeURIComponent(props.name)}`))

const isEditing = ref(false)
const source = ref('')
const original = ref('')
const line = ref(1)

async function edit(): Promise<void> {
  if (!original.value) {
    const file = await readSource(props.name, props.region)
    original.value = source.value = file.code
    line.value = file.line
  }
  isEditing.value = true
}
watch(source, (value, last) => last && runSoon(value))

async function restart(): Promise<void> {
  run(source.value || (await readSource(props.name)).code)
}
function reset(): void {
  source.value = original.value
}
/** The keys are for the game as soon as the pointer is on it, unless somebody writes. */
function focusGame(): void {
  if (!document.activeElement?.closest('input, textarea, [contenteditable]'))
    frame.value?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="example my-6">
    <figure class="overflow-hidden rounded-card bg-surface shadow-card">
      <figcaption class="flex min-h-11 items-center gap-1 border-b border-line px-2 ps-4">
        <span class="min-w-0 flex-1 py-2 text-sm text-ink-2">{{ keys }}</span>
        <Tooltip content="Restart">
          <Button variant="ghost" size="sm" square muted aria-label="Restart the example" @click="restart">
            <template #icon>
              <PhArrowClockwise data-slot="icon" weight="bold" />
            </template>
          </Button>
        </Tooltip>
        <Tooltip content="Open the Ineka editor in this game">
          <Button variant="ghost" size="sm" square muted aria-label="Open the Ineka editor in this game" @click="openEditor">
            <template #icon>
              <PhWrench data-slot="icon" weight="bold" />
            </template>
          </Button>
        </Tooltip>
        <Tooltip content="Open in the playground">
          <a :href="playground" data-plain aria-label="Open the example in the playground" class="inline-flex size-7 items-center justify-center rounded-control text-ink-3 hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent">
            <PhArrowSquareOut class="size-[15px]" weight="bold" aria-hidden="true" />
          </a>
        </Tooltip>
      </figcaption>
      <!-- In a page of its own: its keys, its sounds and its errors stay there. -->
      <iframe ref="frame" :src="url" :title="`Example: ${name.replaceAll('-', ' ')}`" loading="lazy" class="block aspect-video w-full bg-surface" @pointerenter="focusGame" />
      <p v-if="error" role="alert" class="border-t border-line px-4 py-2 font-mono text-xs text-red">
        {{ error }}
      </p>
    </figure>

    <div v-if="$slots.default || isEditing" class="mt-3 overflow-hidden rounded-card bg-surface shadow-card">
      <div class="flex min-h-11 items-center gap-2 border-b border-line px-2 ps-4 text-sm">
        <span class="min-w-0 flex-1 py-2 text-ink-2">
          <template v-if="isEditing">Drag a number, or type. The game follows.</template>
          <template v-else-if="props.try">Try it: {{ props.try }}.</template>
          <template v-else>{{ name }}.ts</template>
        </span>
        <template v-if="isEditing">
          <Button variant="ghost" size="sm" :disabled="source === original" @click="reset">
            Undo all
          </Button>
          <Button variant="outline" size="sm" @click="isEditing = false">
            Done
          </Button>
        </template>
        <Button v-else variant="outline" size="sm" @click="edit">
          <template #icon>
            <PhPencilSimple data-slot="icon" weight="bold" />
          </template>
          Edit
        </Button>
      </div>
      <div v-if="isEditing" class="h-[26rem]">
        <CodeEditor v-model="source" :line="line" />
      </div>
      <div v-else-if="source === original" class="example-code max-h-[30rem] overflow-auto">
        <slot />
      </div>
      <p v-else class="px-4 py-3 text-sm text-ink-2">
        Your version is running. Edit it again, or undo your changes there.
      </p>
    </div>
  </div>
</template>

<style>
/* The code is part of the same card. */
.prose .example-code div[class*="language-"] { margin: 0; box-shadow: none; border-radius: 0; }
</style>
