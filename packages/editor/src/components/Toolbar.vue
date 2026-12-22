<script setup lang="ts">
import type { WindowId } from '../lib/settings'
import type { MenuEntry } from './ui/menu'
import { PhChatCircle, PhCursorClick, PhDotsSixVertical, PhGauge, PhMagnifyingGlass, PhPause, PhPlay, PhSkipForward, PhStack, PhTerminalWindow, PhTreeStructure, PhX } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { MARGIN, useFloating } from '../lib/floating'
import { getShortcut } from '../lib/shortcut'
import { useSession } from '../session'
import { Button } from './ui/button'
import { Menu } from './ui/menu'
import { Separator } from './ui/separator'
import { Toggle } from './ui/toggle'
import { Tooltip } from './ui/tooltip'

defineProps<{ hotkey: string, paletteHotkey: string | false }>()

const SPEEDS = ['0.1', '0.25', '0.5', '1', '2', '4']

const { engine, settings, isPaused, isPaletteOpen, speed, fps, frames, layers, logs, chat, setLayer, setSpeed, togglePause } = useSession()
const { link, isWaiting } = chat

const element = ref<HTMLElement>()
const { style, startMove, moveWithKeys } = useFloating('toolbar', element, { initial: { side: 'center', x: 0, edge: 'bottom', y: MARGIN }, isRigid: true })

const speedItems = computed<MenuEntry[]>(() => [{
  type: 'radio-group',
  name: 'speed',
  label: 'Game speed',
  value: String(speed.value),
  closeOnSelect: true,
  items: SPEEDS.map(value => ({ value, label: `${value}×` })),
}])

const layerItems = computed<MenuEntry[]>(() => [{
  type: 'group',
  label: 'Debug layers',
  items: Object.keys(layers.value).map(name => ({ type: 'checkbox', value: name, label: name, checked: settings.layers.includes(name) })),
}])

const errorCount = computed(() => logs.entries.value.reduce((sum, { level, count }) => sum + (level === 'error' ? count : 0), 0))

const windows = computed<{ id: WindowId, label: string, icon: typeof PhTreeStructure }[]>(() => [
  { id: 'scene', label: 'Scene', icon: PhTreeStructure },
  { id: 'console', label: errorCount.value > 0 ? `Console, errors: ${errorCount.value}` : 'Console', icon: PhTerminalWindow },
  ...link.value ? [{ id: 'chat' as const, label: isWaiting.value ? 'Chat, the agent asks something' : 'Chat', icon: PhChatCircle }] : [],
])

/** The last frames, on a scale that ends at two frames of 60 fps. */
const line = computed(() => frames.value.slice(-32).map((frame, index, all) => `${32 - all.length + index},${(12 - Math.min(frame, 33.4) / 33.4 * 12).toFixed(1)}`).join(' '))
</script>

<template>
  <div
    ref="element"
    role="toolbar"
    aria-label="Editor"
    :style="style"
    class="editor-surface pointer-events-auto fixed z-3 flex w-max flex-wrap items-center gap-0.5 rounded-window p-1"
  >
    <span
      role="button"
      tabindex="0"
      aria-label="Toolbar, move with the arrow keys"
      class="flex h-7 cursor-grab touch-none items-center rounded-chip text-sm text-ink-3 active:cursor-grabbing"
      @pointerdown="startMove"
      @keydown="moveWithKeys"
    >
      <PhDotsSixVertical data-slot="icon" weight="bold" aria-hidden="true" />
    </span>

    <Tooltip :content="isPaused ? 'Resume the game' : 'Pause the game'">
      <Button :variant="isPaused ? 'primary' : 'ghost'" size="sm" square :aria-label="isPaused ? 'Resume the game' : 'Pause the game'" @click="togglePause">
        <template #icon>
          <PhPlay v-if="isPaused" data-slot="icon" weight="fill" />
          <PhPause v-else data-slot="icon" weight="bold" />
        </template>
      </Button>
    </Tooltip>
    <Tooltip v-if="isPaused" content="Run one step">
      <Button variant="ghost" size="sm" square aria-label="Run one step" @click="engine.stepOnce()">
        <template #icon>
          <PhSkipForward data-slot="icon" weight="bold" />
        </template>
      </Button>
    </Tooltip>
    <Menu :items="speedItems" placement="top-start" @radio-change="(_, value) => setSpeed(Number(value))">
      <template #trigger>
        <Tooltip content="Game speed">
          <Button variant="ghost" size="sm" :square="speed === 1" aria-label="Game speed">
            <template #icon>
              <PhGauge data-slot="icon" weight="bold" />
            </template>
            <template v-if="speed !== 1">
              {{ speed }}×
            </template>
          </Button>
        </Tooltip>
      </template>
    </Menu>

    <Separator orientation="vertical" class="mx-1 h-4 self-center" />

    <Toggle v-model:pressed="settings.isSelecting" variant="ghost" size="sm" square muted tooltip="Select and move nodes in the game">
      <template #icon>
        <PhCursorClick data-slot="icon" weight="bold" />
      </template>
    </Toggle>
    <Menu :items="layerItems" placement="top-start" @checked-change="setLayer">
      <template #trigger>
        <Tooltip content="Debug layers">
          <Button variant="ghost" size="sm" square :muted="settings.layers.length === 0" aria-label="Debug layers">
            <template #icon>
              <PhStack data-slot="icon" :weight="settings.layers.length > 0 ? 'fill' : 'bold'" />
            </template>
          </Button>
        </Tooltip>
      </template>
    </Menu>

    <Separator orientation="vertical" class="mx-1 h-4 self-center" />

    <Tooltip content="Search commands and nodes" :shortcut="getShortcut(paletteHotkey)">
      <Button variant="ghost" size="sm" square muted aria-label="Search commands and nodes" aria-haspopup="dialog" @click="isPaletteOpen = true">
        <template #icon>
          <PhMagnifyingGlass data-slot="icon" weight="bold" />
        </template>
      </Button>
    </Tooltip>
    <span v-for="{ id, label, icon } in windows" :key="id" class="relative">
      <Toggle v-model:pressed="settings.windows[id]" variant="ghost" size="sm" square muted :tooltip="label">
        <template #icon>
          <component :is="icon" data-slot="icon" weight="bold" />
        </template>
      </Toggle>
      <span v-if="id === 'console' && errorCount > 0" class="pointer-events-none absolute end-0.5 top-0.5 size-2 rounded-pill bg-red" />
      <span v-else-if="id === 'chat' && isWaiting" class="pointer-events-none absolute end-0.5 top-0.5 size-2 rounded-pill bg-accent" />
    </span>
    <Toggle v-model:pressed="settings.windows.performance" variant="ghost" size="sm" muted tooltip="Performance">
      <span class="flex items-center gap-1.5 text-xs tabular-nums">
        <svg viewBox="0 0 31 12" class="h-3 w-8" preserveAspectRatio="none" aria-hidden="true">
          <polyline :points="line" fill="none" class="stroke-accent" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
        </svg>
        <span class="min-w-10 text-end">{{ fps }} fps</span>
      </span>
    </Toggle>

    <Tooltip content="Close the editor" :shortcut="hotkey">
      <Button variant="ghost" size="sm" square muted aria-label="Close the editor" @click="settings.isOpen = false">
        <template #icon>
          <PhX data-slot="icon" weight="bold" />
        </template>
      </Button>
    </Tooltip>
  </div>
</template>
