<script setup lang="ts">
import { withBase } from 'vitepress'
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useGameFrame } from '../play/game-frame'
import { readSource } from '../play/source'
import { Button } from '../ui/button'

/** The code of an example on one side, open from the start, and its game on the other. */
const props = defineProps<{ name: string }>()

const CodeEditor = defineAsyncComponent(() => import('../play/CodeEditor.vue'))

const box = ref<HTMLElement>()
const frame = ref<HTMLIFrameElement>()
const { error, run, runSoon } = useGameFrame(frame)
const url = ref('')
const code = ref('')
const original = ref('')

let observer: IntersectionObserver | undefined
onMounted(() => {
  // The code editor and the game are only for those who come this far.
  observer = new IntersectionObserver(async ([{ isIntersecting }]) => {
    if (!isIntersecting)
      return
    observer?.disconnect()
    url.value = withBase(`/play.html?name=${props.name}`)
    original.value = code.value = (await readSource(props.name)).code
  }, { rootMargin: '300px' })
  observer.observe(box.value!)
})
onBeforeUnmount(() => observer?.disconnect())
watch(code, (value, last) => last && runSoon(value))
</script>

<template>
  <figure ref="box" class="grid overflow-hidden rounded-card bg-surface shadow-card lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
    <div class="order-2 h-[21rem] min-w-0 border-line max-lg:border-t lg:order-1 lg:h-[26rem] lg:border-e">
      <CodeEditor v-if="code" v-model="code" :line="7" />
    </div>
    <div class="order-1 flex min-w-0 flex-col lg:order-2">
      <iframe v-if="url" ref="frame" :src="url" title="The toy that the code makes" class="block aspect-video w-full bg-[#1c1f2b]" />
      <div v-else class="aspect-video w-full bg-[#1c1f2b]" />
      <figcaption class="flex min-h-14 flex-1 items-center justify-between gap-3 border-t border-line px-4 py-2 text-sm text-ink-2">
        <span v-if="error" role="alert" class="font-mono text-xs text-red">{{ error }}</span>
        <a v-else :href="withBase(`/playground.html?name=${name}`)" class="font-medium text-ink underline decoration-line-strong underline-offset-4">Open it in the playground</a>
        <span class="flex shrink-0 gap-2">
          <Button v-if="code !== original" variant="ghost" size="sm" @click="code = original">Undo all</Button>
          <Button variant="outline" size="sm" @click="run(code)">Again</Button>
        </span>
      </figcaption>
    </div>
  </figure>
</template>
