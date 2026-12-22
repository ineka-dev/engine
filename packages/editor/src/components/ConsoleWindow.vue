<script setup lang="ts">
import type { LogEntry, LogLevel } from '../lib/logs'
import { PhBroom } from '@phosphor-icons/vue'
import { computed, nextTick, onMounted, ref, toRef, watch } from 'vue'
import { useSession } from '../session'
import AskButton from './AskButton.vue'
import CommandLine from './CommandLine.vue'
import FloatingWindow from './FloatingWindow.vue'
import { Button } from './ui/button'
import { Toggle } from './ui/toggle'
import { Tooltip } from './ui/tooltip'

const { logs, settings, chat, runCode } = useSession()

const STYLES: Record<LogLevel, string> = {
  debug: 'text-ink-2',
  info: '',
  warn: 'bg-orange-tint',
  error: 'bg-red-tint',
  input: 'text-ink-2',
  output: '',
}
/** The level is also written, not only shown by the color. */
const MARKS: Record<LogLevel, string> = { debug: 'debug', info: '', warn: 'warn', error: 'error', input: '›', output: '‹' }

const isProblemsOnly = toRef(settings, 'isProblemsOnly')
const isProblem = ({ level }: LogEntry): boolean => level === 'warn' || level === 'error'
const problemCount = computed(() => logs.entries.value.reduce((sum, entry) => sum + (isProblem(entry) ? entry.count : 0), 0))
const entries = computed(() => isProblemsOnly.value ? logs.entries.value.filter(isProblem) : [...logs.entries.value])

const list = ref<HTMLElement>()
let isAtEnd = true

function onScroll(): void {
  const { scrollTop, clientHeight, scrollHeight } = list.value!
  isAtEnd = scrollHeight - scrollTop - clientHeight < 8
}
/** Follows the new messages, unless someone went up to read. */
async function follow(): Promise<void> {
  await nextTick()
  if (isAtEnd && list.value)
    list.value.scrollTop = list.value.scrollHeight
}
watch(entries, follow)

const MAX_QUOTE = 300

function ask({ level, text }: LogEntry): void {
  const [line] = text.split('\n')
  chat.ask(`This ${level === 'error' ? 'error' : 'warning'}: \`${line.length > MAX_QUOTE ? `${line.slice(0, MAX_QUOTE)}…` : line}\` @logs`)
}

function run(code: string): void {
  isAtEnd = true
  runCode(code)
}

onMounted(follow)
</script>

<template>
  <FloatingWindow id="console" title="Console" :initial="{ side: 'left', x: 12, edge: 'bottom', y: 60, width: 480, height: 240, isHeightFixed: true }" :min-width="300" :min-height="132" @close="settings.windows.console = false">
    <template #actions>
      <Toggle v-if="problemCount > 0 || isProblemsOnly" v-model:pressed="isProblemsOnly" variant="ghost" size="xs" muted tooltip="Show only the warnings and errors">
        Problems {{ problemCount }}
      </Toggle>
      <Tooltip content="Clear the console">
        <Button variant="ghost" size="xs" square muted aria-label="Clear the console" @click="logs.clear()">
          <template #icon>
            <PhBroom data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
    </template>

    <div class="flex min-h-0 flex-1 flex-col">
      <div ref="list" role="log" aria-label="Messages" tabindex="0" class="min-h-0 flex-1 overflow-auto px-1.5 font-mono text-xs leading-5" @scroll.passive="onScroll">
        <div v-for="entry in entries" :key="entry.id" class="group/entry mb-px flex gap-2 rounded-chip px-1.5" :class="STYLES[entry.level]" :title="entry.time.toLocaleTimeString()">
          <span class="shrink-0 text-ink-2" :class="!MARKS[entry.level] && 'hidden'">{{ MARKS[entry.level] }}</span>
          <span class="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap">{{ entry.text }}</span>
          <span v-if="entry.count > 1" class="shrink-0 text-ink-2">×{{ entry.count }}</span>
          <AskButton v-if="isProblem(entry)" label="Ask about this" class="-me-1.5 size-5 min-h-5 opacity-0 group-hover/entry:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" @ask="ask(entry)" />
        </div>
      </div>
      <div class="shrink-0 p-1.5">
        <CommandLine @run="run" />
      </div>
    </div>
  </FloatingWindow>
</template>
