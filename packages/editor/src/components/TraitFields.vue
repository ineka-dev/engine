<script setup lang="ts">
import type { FieldEditorHint, NodeId, TraitInstance } from '@ineka/engine'
import { PhCaretRight } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { formatValue } from '../lib/format'
import { useSession } from '../session'
import AskButton from './AskButton.vue'
import NumberField from './NumberField.vue'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Slider } from './ui/slider'
import { Switch } from './ui/switch'

/** The values of one trait, two numbers to a line. An edit goes to all the nodes. */
const props = defineProps<{ trait: TraitInstance, nodes: readonly NodeId[] }>()

/** A longer name does not leave enough room for the number in half a line. */
const MAX_HALF_NAME = 8

const { tick, chat, refresh } = useSession()

const fields = computed(() => {
  void tick.value
  const { def, data } = props.trait
  return def.columns.map(({ key, kind }) => {
    const hint: FieldEditorHint = def.editor?.fields?.[key] ?? {}
    const { min, max } = hint
    const value = data[key][props.nodes[0]] as unknown
    return {
      key,
      kind,
      hint,
      label: `${def.name} ${key}`,
      value,
      isMixed: props.nodes.some(node => data[key][node] !== value),
      range: hint.type === 'slider' && min !== undefined && max !== undefined ? { min, max } : null,
    }
  })
})
const editable = computed(() => fields.value.filter(({ hint }) => !hint.readonly))
/** Computed by the game: worth a look now and then, not worth the room. */
const computedFields = computed(() => fields.value.filter(({ hint }) => hint.readonly))
const isComputedShown = ref(false)

/** The keyboard has the `@` of the message for this: one more stop at each field would be too many. */
function ask(key: string): void {
  chat.askAbout(props.nodes, `.${props.trait.def.name}.${key}`)
}

function set(key: string, getValue: (current: any) => unknown): void {
  const column = props.trait.data[key]
  for (const node of props.nodes)
    column[node] = getValue(column[node])
  refresh()
}

function setNumber(key: string, { min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY }: FieldEditorHint, getValue: (current: number) => number): void {
  set(key, current => Number(Math.min(max, Math.max(min, getValue(current))).toFixed(3)))
}
</script>

<template>
  <div class="grid grid-cols-2 gap-1">
    <template v-for="{ key, kind, hint, label, value, isMixed, range } in editable" :key="key">
      <template v-if="kind === 'number'">
        <div class="group/field relative flex min-w-0" :class="range ? 'col-start-1' : key.length > MAX_HALF_NAME && 'col-span-2'">
          <NumberField
            class="flex-1"
            :value="isMixed ? undefined : value as number"
            :name="key"
            :label="label"
            :step="hint.step"
            @change="next => setNumber(key, hint, () => next)"
            @shift="amount => setNumber(key, hint, current => current + amount)"
          />
          <AskButton :label="`Ask about ${label}`" tabindex="-1" class="absolute end-0.5 top-0.5 size-5 min-h-5 bg-surface opacity-0 group-hover/field:opacity-100 pointer-coarse:hidden" @ask="ask(key)" />
        </div>
        <Slider
          v-if="range"
          size="sm"
          class="self-center px-1"
          :aria-label="label"
          :value="[value as number]"
          :min="range.min"
          :max="range.max"
          :step="hint.step"
          @value-change="([next]) => setNumber(key, hint, () => next)"
        />
      </template>
      <div v-else-if="kind === 'boolean'" class="group/field flex h-6 min-w-0 items-center justify-between gap-2 ps-1.5 text-xs">
        <span class="min-w-0 flex-1 truncate text-ink-2">{{ key }}{{ isMixed ? ' (mixed)' : '' }}</span>
        <AskButton :label="`Ask about ${label}`" tabindex="-1" class="-me-1.5 size-5 min-h-5 bg-surface opacity-0 group-hover/field:opacity-100 pointer-coarse:hidden" @ask="ask(key)" />
        <Switch size="sm" :label="label" :checked="!isMixed && Boolean(value)" @checked-change="next => set(key, () => next ? 1 : 0)" />
      </div>
      <label v-else class="group/field relative col-span-2 flex h-6 min-w-0 items-center gap-2 ps-1.5 text-xs">
        <span class="shrink-0 text-ink-2">{{ key }}</span>
        <Input v-if="typeof value === 'string'" size="xs" variant="subtle" class="min-w-0 flex-1" :aria-label="label" :value="isMixed ? '' : value" :placeholder="isMixed ? 'Mixed' : ''" @input="next => set(key, () => next)" />
        <span v-else class="min-w-0 truncate font-mono" :title="formatValue(value)">{{ isMixed ? 'Mixed' : formatValue(value, 2) }}</span>
        <AskButton :label="`Ask about ${label}`" tabindex="-1" class="absolute end-0.5 top-0.5 size-5 min-h-5 bg-surface opacity-0 group-hover/field:opacity-100 pointer-coarse:hidden" @ask="ask(key)" />
      </label>
    </template>

    <div v-if="computedFields.length > 0" class="col-span-2">
      <Button variant="ghost" size="xs" muted :aria-expanded="isComputedShown" @click="isComputedShown = !isComputedShown">
        <template #icon>
          <PhCaretRight data-slot="icon" weight="bold" class="motion-transform-press" :class="isComputedShown && 'rotate-90'" />
        </template>
        Computed
      </Button>
      <dl v-if="isComputedShown" class="m-0 grid grid-cols-2 gap-x-3 px-1.5 text-xs leading-5">
        <div v-for="{ key, label, value, isMixed } in computedFields" :key="key" class="group/field relative flex min-w-0 justify-between gap-2">
          <dt class="truncate text-ink-2">
            {{ key }}
          </dt>
          <dd class="m-0 tabular-nums">
            {{ isMixed ? 'Mixed' : typeof value === 'number' ? Number(value.toFixed(2)) : formatValue(value, 2) }}
          </dd>
          <AskButton :label="`Ask about ${label}`" tabindex="-1" class="absolute end-0 top-0 size-5 min-h-5 bg-surface opacity-0 group-hover/field:opacity-100 pointer-coarse:hidden" @ask="ask(key)" />
        </div>
      </dl>
    </div>
  </div>
</template>
