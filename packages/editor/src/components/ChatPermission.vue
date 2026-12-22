<script setup lang="ts">
import type { ChatEntry } from '@ineka/agent/protocol'
import { PhCheck, PhProhibit } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { useSession } from '../session'
import { Button } from './ui/button'

/** The agent asks before it does something. */
const props = defineProps<{ entry: Extract<ChatEntry, { kind: 'permission' }> }>()

const { link } = useSession().chat
const isSent = ref(false)
const answer = computed(() => props.entry.options.find(({ id }) => id === props.entry.answer))
/** The one that most people choose is easy to find. */
const main = computed(() => props.entry.options.find(({ isAllowed }) => isAllowed))

function choose(option: string): void {
  isSent.value = true
  link.value?.request({ type: 'answer', entry: props.entry.id, option })
}
</script>

<template>
  <p v-if="entry.answer !== undefined" class="m-0 flex items-center gap-1.5 text-xs text-ink-2">
    <component :is="answer?.isAllowed ? PhCheck : PhProhibit" data-slot="icon" weight="bold" class="size-3 shrink-0 text-ink-3" aria-hidden="true" />
    <span class="min-w-0 truncate" :title="entry.title">{{ entry.title }}</span>
    <span class="shrink-0 text-ink-3">{{ answer?.label ?? 'Cancelled' }}</span>
  </p>
  <section v-else aria-label="The agent asks" class="flex flex-col gap-2 rounded-card bg-inset p-2.5 text-xs">
    <p class="m-0 font-medium wrap-anywhere">
      {{ entry.title }}
    </p>
    <pre v-if="entry.detail" class="m-0 max-h-32 overflow-auto font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap text-ink-2" tabindex="0">{{ entry.detail }}</pre>
    <div class="flex flex-wrap gap-1">
      <Button v-for="option in entry.options" :key="option.id" :variant="option === main ? 'primary' : 'ghost'" size="xs" :disabled="isSent" @click="choose(option.id)">
        {{ option.label }}
      </Button>
    </div>
  </section>
</template>
