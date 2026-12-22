<script setup lang="ts">
import type { Edges, Frame } from '../lib/layout'
import type { FloatingId } from '../lib/settings'
import { PhX } from '@phosphor-icons/vue'
import { ref } from 'vue'
import { useFloating } from '../lib/floating'
import { useSession } from '../session'
import { Button } from './ui/button'

/** A panel over the game: drag it by its header, resize it from any edge or corner. */
const props = defineProps<{ id: FloatingId, title: string, initial: Frame, minWidth: number, minHeight: number, maxWidth?: number, closeLabel?: string }>()
defineEmits<{ close: [] }>()

const { front, desk } = useSession()
const element = ref<HTMLElement>()
const { style, startMove, startResize, resetSize, moveWithKeys } = useFloating(props.id, element, props)
front.value = props.id

/** Mostly outside of the window: the scrollbars and the buttons by the edges stay easy to reach. */
const HANDLES: { edges: Edges, place: string }[] = [
  { edges: { y: 'top' }, place: 'inset-x-2 -top-1.5 h-2 cursor-ns-resize' },
  { edges: { y: 'bottom' }, place: 'inset-x-2 -bottom-1.5 h-2 cursor-ns-resize' },
  { edges: { x: 'left' }, place: 'inset-y-2 -start-1.5 w-2 cursor-ew-resize' },
  { edges: { x: 'right' }, place: 'inset-y-2 -end-1.5 w-2 cursor-ew-resize' },
  { edges: { x: 'left', y: 'top' }, place: '-top-1.5 -start-1.5 size-4 cursor-nwse-resize' },
  { edges: { x: 'right', y: 'bottom' }, place: '-end-1.5 -bottom-1.5 size-4 cursor-nwse-resize' },
  { edges: { x: 'right', y: 'top' }, place: '-top-1.5 -end-1.5 size-4 cursor-nesw-resize' },
  { edges: { x: 'left', y: 'bottom' }, place: '-bottom-1.5 -start-1.5 size-4 cursor-nesw-resize' },
]
</script>

<template>
  <section
    ref="element"
    :aria-label="title"
    :style="style"
    class="editor-surface pointer-events-auto fixed flex flex-col rounded-window text-ink"
    :class="[front === id ? 'z-2' : 'z-1', desk.active.value === id && 'is-active']"
    @pointerdown.capture="front = id"
  >
    <header class="flex h-9 shrink-0 cursor-grab touch-none items-center gap-0.5 ps-3 pe-1.5 select-none active:cursor-grabbing" @pointerdown="startMove">
      <slot name="title">
        <h2
          class="min-w-0 truncate rounded-chip pe-0.5 text-xs font-medium"
          tabindex="0"
          role="button"
          :aria-label="`${title}, move with the arrow keys, resize with Shift and the arrow keys`"
          @keydown="moveWithKeys"
        >
          {{ title }}
        </h2>
      </slot>
      <span class="flex-1" />
      <slot name="actions" />
      <Button variant="ghost" size="xs" square muted :aria-label="closeLabel ?? `Close ${title}`" @click="$emit('close')">
        <template #icon>
          <PhX data-slot="icon" weight="bold" />
        </template>
      </Button>
    </header>
    <div class="flex min-h-0 flex-1 flex-col">
      <slot />
    </div>
    <!-- The keyboard resizes from the title. -->
    <div
      v-for="{ edges, place } in HANDLES"
      :key="place"
      data-slot="resize-handle"
      :data-edges="[edges.y, edges.x].filter(Boolean).join('-')"
      class="absolute touch-none"
      :class="place"
      aria-hidden="true"
      @pointerdown="startResize($event, edges)"
      @dblclick="resetSize(edges)"
    />
  </section>
</template>
