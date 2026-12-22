import type { Ref } from 'vue'
import type { FromGame, ToGame } from './messages'
import { onBeforeUnmount, onMounted, ref } from 'vue'

export interface GameFrame {
  /** What went wrong in the code, or empty. */
  error: Ref<string>
  /** Whether a game has started. */
  isRunning: Ref<boolean>
  run: (code: string) => void
  /** The last message waits for the frame to be ready. */
  send: (message: ToGame) => void
  /** Runs once the reader has stopped to type. */
  runSoon: (code: string) => void
  openEditor: () => void
}

/** Talks to the page that runs a game: see `PlayPage.vue`. */
export function useGameFrame(frame: Ref<HTMLIFrameElement | undefined>): GameFrame {
  const error = ref('')
  const isRunning = ref(false)
  let isReady = false
  /** For a frame that starts, or starts again. */
  let last: ToGame | undefined
  let timer = 0

  const send = (message: ToGame): void => {
    if (message.type !== 'ineka:open-editor')
      last = message
    if (isReady)
      frame.value?.contentWindow?.postMessage(message, location.origin)
  }
  const run = (code: string): void => {
    clearTimeout(timer)
    send({ type: 'ineka:run', code })
  }
  const onMessage = ({ origin, source, data }: MessageEvent<FromGame>): void => {
    if (origin !== location.origin || source !== frame.value?.contentWindow)
      return
    if (data.type === 'ineka:ready') {
      isReady = true
      isRunning.value = false
      if (last)
        send(last)
    }
    else if (data.type === 'ineka:running') {
      error.value = ''
      isRunning.value = true
    }
    else if (data.type === 'ineka:error') {
      error.value = data.message
    }
  }
  onMounted(() => addEventListener('message', onMessage))
  onBeforeUnmount(() => {
    removeEventListener('message', onMessage)
    clearTimeout(timer)
  })

  return {
    error,
    isRunning,
    run,
    send,
    runSoon(code) {
      clearTimeout(timer)
      timer = window.setTimeout(run, 250, code)
    },
    openEditor() {
      send({ type: 'ineka:open-editor' })
      frame.value?.focus()
    },
  }
}
