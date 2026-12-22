<script setup lang="ts">
import { computed, ref } from 'vue'

/** The duration of the last frames, against the 16.7 ms a frame has at 60 fps. */
const props = defineProps<{ frames: number[] }>()

const WIDTH = 480
const HEIGHT = 56
const COUNT = 120
const BUDGET = 1000 / 60

/** The scale only moves by whole steps, so that the line can be compared from one moment to the next. */
const max = computed(() => {
  const longest = Math.max(BUDGET, ...props.frames)
  return [33.4, 66.7, 133.4, 266.7].find(step => longest <= step) ?? longest
})
const getX = (index: number): number => (COUNT - props.frames.length + index) / (COUNT - 1) * WIDTH
const getY = (duration: number): number => HEIGHT - duration / max.value * HEIGHT

const points = computed(() => props.frames.map((frame, index) => `${getX(index).toFixed(1)},${getY(frame).toFixed(1)}`).join(' '))

const pointer = ref<number | null>(null)
const hovered = computed(() => {
  if (pointer.value === null || props.frames.length === 0)
    return null
  const index = Math.min(props.frames.length - 1, Math.max(0, Math.round(pointer.value * (COUNT - 1)) - COUNT + props.frames.length))
  return { x: getX(index) / WIDTH * 100, duration: props.frames[index], age: props.frames.length - 1 - index }
})

function onPointerMove(event: PointerEvent): void {
  const { x, width } = (event.currentTarget as Element).getBoundingClientRect()
  pointer.value = (event.clientX - x) / width
}
</script>

<template>
  <figure class="m-0 flex flex-col gap-1">
    <figcaption class="flex justify-between text-xs text-ink-2">
      <span>Frame time</span>
      <span class="tabular-nums">{{ hovered ? `${hovered.duration.toFixed(1)} ms, ${hovered.age} frames ago` : `0 to ${max.toFixed(0)} ms` }}</span>
    </figcaption>
    <div class="relative h-14" @pointermove="onPointerMove" @pointerleave="pointer = null">
      <svg class="size-full" :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" :x2="WIDTH" :y1="HEIGHT" :y2="HEIGHT" class="stroke-line" vector-effect="non-scaling-stroke" />
        <line x1="0" :x2="WIDTH" :y1="getY(BUDGET)" :y2="getY(BUDGET)" class="stroke-line-strong" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
        <polyline :points="points" fill="none" class="stroke-accent" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      </svg>
      <span class="absolute start-0 text-2xs text-ink-2" :style="{ top: `${getY(BUDGET)}px`, transform: 'translateY(-100%)' }">60 fps</span>
      <span v-if="hovered" class="absolute inset-y-0 w-px bg-ink-3" :style="{ insetInlineStart: `${hovered.x}%` }" />
    </div>
  </figure>
</template>
