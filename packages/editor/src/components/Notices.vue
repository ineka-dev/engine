<script setup lang="ts">
import type { LogEntry } from '../lib/logs'
import { PhWarning, PhWarningCircle } from '@phosphor-icons/vue'
import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { useSession } from '../session'

/** The last problems of the game, shown for a moment while the console is closed. */
const DURATION = 6000
const MAX_NOTICES = 3

const { logs, settings } = useSession()
const notices = shallowRef<LogEntry[]>([])
const timers = new Map<number, ReturnType<typeof setTimeout>>()

let lastId = logs.entries.value.at(-1)?.id ?? -1
watch(logs.entries, (entries) => {
  for (const entry of entries) {
    if (entry.id <= lastId)
      continue
    lastId = entry.id
    if (entry.level !== 'warn' && entry.level !== 'error')
      continue
    notices.value = [...notices.value, entry].slice(-MAX_NOTICES)
    timers.set(entry.id, setTimeout(() => {
      timers.delete(entry.id)
      notices.value = notices.value.filter(({ id }) => id !== entry.id)
    }, DURATION))
  }
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div role="status" class="fixed bottom-15 start-1/2 z-1 flex w-80 max-w-[calc(100vw-24px)] -translate-x-1/2 flex-col gap-1.5">
    <TransitionGroup name="editor-window">
      <button
        v-for="notice in notices"
        :key="notice.id"
        type="button"
        data-slot="notice"
        class="editor-surface pointer-events-auto flex cursor-pointer items-start gap-2 rounded-card px-3 py-2 text-start text-xs text-ink"
        @click="settings.windows.console = true"
      >
        <component
          :is="notice.level === 'error' ? PhWarningCircle : PhWarning"
          data-slot="icon"
          weight="fill"
          class="mt-0.5 shrink-0 text-sm"
          :class="notice.level === 'error' ? 'text-red' : 'text-orange'"
          :aria-label="notice.level === 'error' ? 'Error' : 'Warning'"
        />
        <span class="line-clamp-3 min-w-0 wrap-anywhere">{{ notice.text }}</span>
      </button>
    </TransitionGroup>
  </div>
</template>
