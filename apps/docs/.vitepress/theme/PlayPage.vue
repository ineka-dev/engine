<script setup lang="ts">
import type { FromGame, ToGame } from './play/messages'
import type { Game, Setup } from './play/player'
import { onMounted, ref } from 'vue'
import { compile } from './play/compile'
import { createPlayer } from './play/player'

/** One game alone, in the frame of a guide, in the playground or in a tab. */
const examples = import.meta.glob<{ setup: Setup }>(['../../examples/**/*.ts', '!../../examples/**/*.test.ts'])
/** The ones that `@ineka/three` draws. */
const EXAMPLES_3D = ['tank']

const stage = ref<HTMLElement>()
const error = ref('')
/** The page around the game shows its errors. */
const isAlone = ref(false)
/** The game is then at the top, to leave some room for the toolbar when the frame is higher than the game. */
const hasEditor = ref(false)

const LABELS: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }
const touchKeys = ref<string[]>([])
function press(type: 'keydown' | 'keyup', code: string): void {
  window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
}

function send(message: FromGame): void {
  if (window.parent !== window)
    window.parent.postMessage(message, location.origin)
}
function showError(reason: unknown): void {
  const { cause } = reason as Error
  const message = cause instanceof Error ? cause.message : reason instanceof Error ? reason.message : String(reason)
  error.value = message
  send({ type: 'ineka:error', message })
}

async function start(): Promise<void> {
  isAlone.value = window.parent === window
  const parameters = new URLSearchParams(location.search)
  const name = parameters.get('name')
  touchKeys.value = parameters.get('touch')?.split(' ').filter(Boolean) ?? []
  hasEditor.value = parameters.has('editor')
  document.title = `${name ?? 'Game'} | Ineka`

  const player = await createPlayer(stage.value!, { hasEditor: hasEditor.value, onError: showError })
  const run = async (load: () => Promise<Game>): Promise<void> => {
    // The last game goes on while the code cannot be read.
    const game = await load()
    error.value = ''
    await player.run(game)
    if (!error.value)
      send({ type: 'ineka:running' })
  }

  addEventListener('message', ({ origin, data }: MessageEvent<ToGame>) => {
    if (origin !== location.origin)
      return
    if (data.type === 'ineka:open-editor')
      void player.openEditor()
    else if (data.type === 'ineka:run')
      run(() => compile(data.code)).catch(showError)
    else if (data.type === 'ineka:parts')
      run(async () => ({ setup: (await import('./home/parts')).createParts(new Set(data.parts)) })).catch(showError)
  })
  addEventListener('keydown', event => event.key === 'F2' && void player.openEditor())
  send({ type: 'ineka:ready' })

  // Without a name, the page around it sends the code.
  if (name) {
    const load = examples[`../../examples/${name}.ts`]
    if (!load)
      throw new Error(`There is no example "${name}"`)
    await run(async () => ({ setup: (await load()).setup, is3D: EXAMPLES_3D.includes(name) }))
  }
}

onMounted(() => start().catch((reason: unknown) => {
  isAlone.value = window.parent === window
  console.error(reason)
  showError(reason)
}))
</script>

<template>
  <div class="fixed inset-0 overflow-hidden bg-[#1c1f2b]">
    <div ref="stage" :class="hasEditor ? 'items-start' : 'items-center'" class="absolute inset-0 flex justify-center *:shrink-0" />
    <!-- For those who have no keyboard. -->
    <div v-if="touchKeys.length > 0" class="pointer-events-none absolute inset-x-2 bottom-2 hidden justify-between gap-2 pointer-coarse:flex">
      <button
        v-for="key in touchKeys" :key="key" type="button" :aria-label="key"
        class="pointer-events-auto h-10 min-w-10 touch-none rounded-lg bg-[#5a6284]/70 px-3 text-sm font-medium text-white select-none active:bg-[#5a6284]"
        @pointerdown="press('keydown', key)" @pointerup="press('keyup', key)" @pointercancel="press('keyup', key)" @contextmenu.prevent
      >
        {{ LABELS[key] ?? key.replace(/^Key|^Digit/, '') }}
      </button>
    </div>
    <p v-if="error && isAlone" role="alert" class="absolute inset-x-3 bottom-3 rounded-lg bg-[#3a4058] px-3 py-2 text-sm text-[#ffd0d8]">
      {{ error }}
    </p>
  </div>
</template>
