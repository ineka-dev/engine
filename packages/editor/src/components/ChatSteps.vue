<script setup lang="ts">
import type { ChatStep as Step } from '../lib/chat-rows'
import { computed } from 'vue'
import ChatStep from './ChatStep.vue'
import { Collapsible } from './ui/collapsible'
import { Shimmer } from './ui/shimmer'

/** What an agent did between two texts: one line, however many steps it took. */
const props = defineProps<{ steps: Step[] }>()

const running = computed(() => props.steps.findLast(({ status }) => status === 'running'))
const summary = computed(() => {
  const failed = props.steps.filter(({ status }) => status === 'failed').length
  return `${props.steps.length} steps${failed > 0 ? `, ${failed} failed` : ''}`
})
</script>

<template>
  <ChatStep v-if="steps.length === 1" :step="steps[0]" />
  <Collapsible v-else variant="inline" caret="start" :meta="running ? summary : undefined" trigger-class="gap-1.5 py-0.5 text-xs font-normal">
    <template #label>
      <Shimmer v-if="running">
        {{ running.title }}
      </Shimmer>
      <template v-else>
        {{ summary }}
      </template>
    </template>
    <div class="flex flex-col ps-4">
      <ChatStep v-for="step in steps" :key="step.id" :step="step" />
    </div>
  </Collapsible>
</template>
