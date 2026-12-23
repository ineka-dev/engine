<script setup lang="ts">
import type { System } from '@ineka/engine'
import { computed } from 'vue'
import { formatBytes } from '../lib/format'
import { useSession } from '../session'
import FloatingWindow from './FloatingWindow.vue'
import FrameChart from './FrameChart.vue'
import { Switch } from './ui/switch'

const { engine, tick, frames, timings, graphics, settings, refresh } = useSession()

/** What the arrays of the traits take. Objects are not counted: their size is unknown. */
function getTraitMemory(): number {
  let bytes = 0
  for (const { data } of engine.traits) {
    for (const column of Object.values(data)) {
      if (ArrayBuffer.isView(column))
        bytes += column.byteLength
    }
  }
  return bytes
}

const total = computed(() => timings.value.reduce((sum, { average }) => sum + average, 0))
const usage = computed(() => {
  void tick.value
  return `${engine.graph.activeNodeCount} nodes, ${formatBytes(getTraitMemory())} of traits`
})

function setEnabled(system: System, isEnabled: boolean): void {
  system.enabled = isEnabled
  settings.systemsOff = settings.systemsOff.filter(name => name !== system.name)
  if (!isEnabled)
    settings.systemsOff.push(system.name)
  refresh()
}
</script>

<template>
  <FloatingWindow id="performance" title="Performance" :initial="{ side: 'left', x: 12, edge: 'top', y: 12, width: 288, height: 400 }" :min-width="232" :min-height="148" :max-width="560" @close="settings.windows.performance = false">
    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-3 pt-1 pb-3 text-xs">
      <FrameChart :frames="frames" />
      <section v-if="graphics !== undefined" aria-label="Graphics card">
        <h3 class="m-0 flex h-7 items-center justify-between text-xs font-medium">
          <span>Graphics card</span>
          <span v-if="graphics" class="tabular-nums">{{ graphics.average.toFixed(2) }} ms</span>
          <span v-else class="font-normal text-ink-2" title="This browser does not tell how long the graphics card works">not available</span>
        </h3>
        <ul v-if="graphics?.passes.length" class="m-0 flex list-none flex-col p-0">
          <li v-for="{ name, average } in graphics.passes" :key="name" class="flex h-6 items-center gap-2">
            <span class="min-w-0 flex-1 truncate">{{ name }}</span>
            <span class="text-ink-2 tabular-nums">{{ average.toFixed(2) }} ms</span>
          </li>
        </ul>
      </section>
      <section aria-label="Systems">
        <h3 class="m-0 flex h-7 items-center justify-between text-xs font-medium">
          <span>Systems</span>
          <span class="tabular-nums">{{ total.toFixed(2) }} ms</span>
        </h3>
        <ul class="m-0 flex list-none flex-col p-0">
          <li v-for="({ system, average, peak }, index) in timings" :key="index" class="flex h-7 items-center gap-2" :title="`${system.phase}, longest ${peak.toFixed(2)} ms`">
            <span class="min-w-0 flex-1 truncate" :class="!system.enabled && 'text-ink-2'">{{ system.name }}</span>
            <span class="text-ink-2 tabular-nums">{{ system.enabled ? `${average.toFixed(2)} ms` : 'off' }}</span>
            <Switch size="sm" :label="`Run ${system.name}`" :checked="system.enabled" @checked-change="isEnabled => setEnabled(system, isEnabled)" />
          </li>
        </ul>
      </section>
      <p class="m-0 border-t border-line pt-2 text-ink-2">
        {{ usage }}
      </p>
    </div>
  </FloatingWindow>
</template>
