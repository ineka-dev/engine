<script setup lang="ts">
import type { DrawWork, ModelWork } from '@ineka/test'
import { computed } from 'vue'
import { formatBytes, formatPlural, formatCount } from '../lib/format'

/** What the graphics card is asked to do in one frame, and the models that ask the most. */
const props = defineProps<{ work: DrawWork & { models?: ModelWork[] } }>()

const MAX_MODELS = 5

/** What is almost nothing next to the rest is left out. */
const models = computed(() => props.work.models?.slice(0, MAX_MODELS).filter(({ triangles }) => triangles > props.work.triangles / 100) ?? [])

const changes = computed(() => [
  props.work.programChanges > 0 && formatPlural(props.work.programChanges, 'shader change'),
  props.work.sentBytes > 0 && `${formatBytes(props.work.sentBytes)} sent`,
].filter(Boolean).join(', '))
</script>

<template>
  <div class="flex flex-col text-ink-2 tabular-nums">
    <p class="m-0 leading-5">
      {{ formatPlural(work.drawCalls, 'draw call') }}, {{ formatPlural(work.triangles, 'triangle') }}
    </p>
    <p v-if="changes" class="m-0 leading-5">
      {{ changes }}
    </p>
    <ul v-if="models.length" class="m-0 flex list-none flex-col p-0 pt-1" aria-label="Heaviest models, in triangles">
      <li v-for="model in models" :key="model.name" class="flex h-5 items-center gap-2" :title="`${model.name}: ${formatPlural(model.triangles, 'triangle')} in ${formatPlural(model.drawCalls, 'draw call')}`">
        <span class="min-w-0 flex-1 truncate">{{ model.name }}</span>
        <span>{{ formatCount(model.triangles) }}</span>
      </li>
    </ul>
  </div>
</template>
