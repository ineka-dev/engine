<script setup lang="ts">
import { ref, watch } from 'vue'
import { InputGroup } from './ui/input-group'

/**
 * A number the game may change at any time: it follows the game, except while it is being edited.
 * Without a value, the selected nodes have different ones.
 * Drag its name to change it, or use the arrow keys (with Shift, ten times faster).
 */
const props = withDefaults(defineProps<{ value?: number, name: string, label: string, step?: number }>(), { value: undefined, step: 1 })
const emit = defineEmits<{
  change: [value: number]
  /** Adds to the value, which keeps the differences between several nodes. */
  shift: [amount: number]
}>()

const round = (value: number): number => Number(value.toFixed(3))
const format = (value?: number): string => Number.isFinite(value) ? String(round(value!)) : ''

const text = ref(format(props.value))
let isEditing = false

watch(() => props.value, (value) => {
  if (!isEditing)
    text.value = format(value)
})

function onInput(value: string): void {
  const number = Number(value.replace(',', '.'))
  if (value.trim() !== '' && Number.isFinite(number))
    emit('change', number)
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Enter') {
    text.value = format(props.value)
    return
  }
  const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0
  if (direction === 0)
    return
  event.preventDefault()
  emit('shift', direction * props.step * (event.shiftKey ? 10 : 1))
  // The new value comes back through the game.
  requestAnimationFrame(() => text.value = format(props.value))
}

function onFocus(): void {
  isEditing = true
}

function onBlur(): void {
  isEditing = false
  text.value = format(props.value)
}

/** Where the drag of the name was last seen. */
let scrubX: number | null = null

function startScrub(event: PointerEvent): void {
  if (event.button !== 0)
    return
  event.preventDefault()
  scrubX = event.clientX
  ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
}

function stopScrub(): void {
  scrubX = null
}

function onScrub(event: PointerEvent): void {
  if (scrubX === null || event.clientX === scrubX)
    return
  emit('shift', (event.clientX - scrubX) * props.step * (event.shiftKey ? 10 : 1))
  scrubX = event.clientX
}
</script>

<template>
  <InputGroup
    v-model:value="text"
    size="xs"
    variant="subtle"
    inputmode="decimal"
    autocomplete="off"
    class="min-w-0 tabular-nums"
    :aria-label="label"
    :placeholder="value === undefined ? 'Mixed' : ''"
    @input="onInput"
    @focusin="onFocus"
    @focusout="onBlur"
    @keydown="onKeyDown"
  >
    <template #start>
      <span
        class="cursor-ew-resize touch-none truncate text-xs text-ink-2 select-none"
        :title="`${name}: drag to change it`"
        @pointerdown="startScrub"
        @pointermove="onScrub"
        @pointerup="stopScrub"
        @pointercancel="stopScrub"
      >{{ name }}</span>
    </template>
  </InputGroup>
</template>
