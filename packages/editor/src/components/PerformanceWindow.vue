<script setup lang="ts">
import type { System } from '@ineka/engine'
import { computed } from 'vue'
import { formatBytes } from '../lib/format'
import { useSession } from '../session'
import DrawWork from './DrawWork.vue'
import FloatingWindow from './FloatingWindow.vue'
import FrameChart from './FrameChart.vue'
import { Collapsible } from './ui/collapsible'
import { Switch } from './ui/switch'

const { engine, tick, frames, timings, graphics, work, longFrames, settings, refresh } = useSession()

/** A row that opens, as wide as the others. */
const ROW = 'h-7 w-[calc(100%_+_12px)] max-w-none gap-1.5 py-0 text-xs font-normal text-ink tabular-nums'

/** The parts of the frame that the game has named, with what is known of each one. */
const passes = computed(() => {
  const times = new Map(graphics.value?.passes.map(({ name, average }) => [name, average]))
  const works = new Map(work.value?.passes.filter(({ name }) => name).map(pass => [pass.name, pass]))
  return Array.from(new Set([...times.keys(), ...works.keys()]), name => ({ name, time: times.get(name), work: works.get(name) }))
})
/** The models are in the passes when there are some. */
const wholeWork = computed(() => work.value && { ...work.value, models: passes.value.length > 0 ? [] : work.value.passes[0]?.models })

function getAge(time: number): string {
  void tick.value
  return `${Math.max(0, Math.round((performance.now() - time) / 1000))} s ago`
}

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
      <section v-if="longFrames.length" aria-label="Longest frames">
        <h3 class="m-0 flex h-7 items-center text-xs font-medium">
          Longest frames
        </h3>
        <Collapsible v-for="{ duration, time, reasons } in longFrames" :key="time" variant="inline" caret="start" :label="reasons[0] ?? 'Nothing in the game explains it'" :meta="`${duration.toFixed(0)} ms`" :trigger-class="ROW" label-class="flex-1 first-letter:uppercase">
          <ul class="m-0 flex list-none flex-col gap-1 ps-5 pt-0.5 pb-2 leading-normal text-ink-2">
            <li v-for="reason in reasons" :key="reason" class="wrap-anywhere first-letter:uppercase">
              {{ reason }}
            </li>
            <li v-if="!reasons.length">
              The page may paint something new, such as a gradient, a filter or a shadow in CSS.
            </li>
            <li>{{ getAge(time) }}</li>
          </ul>
        </Collapsible>
      </section>
      <section v-if="graphics !== undefined || work" aria-label="Graphics card">
        <h3 class="m-0 flex h-7 items-center justify-between text-xs font-medium">
          <span>Graphics card</span>
          <span v-if="graphics" class="tabular-nums">{{ graphics.average.toFixed(2) }} ms</span>
          <span v-else class="font-normal text-ink-2" title="This browser does not tell how long the graphics card works">not available</span>
        </h3>
        <DrawWork v-if="wholeWork" :work="wholeWork" class="pb-1" />
        <Collapsible v-for="pass in passes" :key="pass.name" variant="inline" caret="start" :label="pass.name" :meta="pass.time === undefined ? undefined : `${pass.time.toFixed(2)} ms`" :disabled="!pass.work" :trigger-class="`${ROW} data-disabled:opacity-100`" label-class="flex-1">
          <DrawWork v-if="pass.work" :work="pass.work" class="ps-5 pt-0.5 pb-2" />
        </Collapsible>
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
