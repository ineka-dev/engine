<script setup lang="ts">
import type { Engine } from '@ineka/engine'
import { withBase } from 'vitepress'
import { onMounted, ref } from 'vue'

/** One example alone, in the frame of a guide or in a tab. It is the `main.ts` of the guide "Installation". */
const examples = import.meta.glob<{ setup: (engine: Engine) => void | Promise<void> }>(['../../examples/**/*.ts', '!../../examples/**/*.test.ts'])

const stage = ref<HTMLElement>()
const error = ref('')
/** The game is then at the top, to leave some room for the toolbar when the frame is higher than the game. */
const hasEditor = ref(false)

const LABELS: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }
const touchKeys = ref<string[]>([])
function press(type: 'keydown' | 'keyup', code: string): void {
  window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
}

async function start(): Promise<void> {
  const parameters = new URLSearchParams(location.search)
  const name = parameters.get('name') ?? ''
  touchKeys.value = parameters.get('touch')?.split(' ').filter(Boolean) ?? []
  document.title = `${name} | Ineka`
  const load = examples[`../../examples/${name}.ts`]
  if (!load)
    throw new Error(`There is no example "${name}"`)

  const [PIXI, { Engine }, { pixiPlugin }, { setup }] = await Promise.all([import('pixi.js'), import('@ineka/engine'), import('@ineka/pixi'), load()])
  const app = new PIXI.Application()
  await app.init({ width: 640, height: 360, backgroundColor: '#c6d6ff', antialias: true })
  await PIXI.Assets.load({ alias: 'cast', src: withBase('/sprites/cast.json') })
  stage.value!.appendChild(app.canvas)

  const engine = new Engine()
  engine.use(pixiPlugin({ app, fitTo: stage.value }))

  let isOpen = false
  const openEditor = async (): Promise<void> => {
    if (isOpen)
      return
    isOpen = true
    const { editorPlugin } = await import('@ineka/editor/always')
    engine.use(editorPlugin({ open: true }))
  }
  hasEditor.value = parameters.has('editor')
  await setup(engine)
  // After the plugins of the game: the editor reads their debug layers when it opens.
  if (hasEditor.value)
    await openEditor()
  engine.run()

  // The editor is big: it is loaded when somebody wants it.
  addEventListener('message', event => event.origin === location.origin && event.data === 'open-editor' && void openEditor())
  addEventListener('keydown', event => event.key === 'F2' && void openEditor())

  // An example out of sight does not use the processor.
  let hasPaused = false
  new IntersectionObserver(([{ isIntersecting }]) => {
    if (!isIntersecting && !engine.isPaused) {
      engine.pause()
      hasPaused = true
    }
    else if (isIntersecting && hasPaused) {
      engine.resume()
      hasPaused = false
    }
  }).observe(stage.value!)
}

onMounted(() => start().catch((reason: unknown) => {
  console.error(reason)
  error.value = reason instanceof Error ? reason.message : String(reason)
}))
</script>

<template>
  <div class="fixed inset-0 overflow-hidden bg-[#10141c]">
    <div ref="stage" :class="hasEditor ? 'items-start' : 'items-center'" class="absolute inset-0 flex justify-center *:shrink-0" />
    <!-- For those who have no keyboard. -->
    <div v-if="touchKeys.length > 0" class="pointer-events-none absolute inset-x-2 bottom-2 hidden justify-between gap-2 pointer-coarse:flex">
      <button
        v-for="key in touchKeys" :key="key" type="button" :aria-label="key"
        class="pointer-events-auto h-10 min-w-10 touch-none rounded-lg bg-white/15 px-3 text-sm font-medium text-white select-none active:bg-white/35"
        @pointerdown="press('keydown', key)" @pointerup="press('keyup', key)" @pointercancel="press('keyup', key)" @contextmenu.prevent
      >{{ LABELS[key] ?? key.replace(/^Key|^Digit/, '') }}</button>
    </div>
    <p v-if="error" role="alert" class="absolute inset-0 grid place-items-center p-6 text-center text-sm text-[#ffb4ab]">
      {{ error }}
    </p>
  </div>
</template>
