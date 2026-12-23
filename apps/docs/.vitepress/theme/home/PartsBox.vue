<script setup lang="ts">
import { withBase } from 'vitepress'
import { computed, onMounted, ref } from 'vue'
import { PACKAGES } from '../../nav'
import { useGameFrame } from '../play/game-frame'
import { Switch } from '../ui/switch'

/** The packages as switches, on one running game. */
interface Part {
  name: string
  /** What the game gains. */
  text: string
  /** What the player can do now. */
  hint?: string
  needs?: string
}
const BASE: Part[] = [
  { name: 'engine', text: 'Nodes, traits, systems, the loop' },
  { name: 'pixi', text: 'Draws shapes, sprites and texts' },
]
const PARTS: Part[] = [
  { name: 'keyboard', text: 'The player runs and jumps', hint: 'Arrows run, Space jumps.' },
  { name: 'collision', text: 'Boxes are solid, coins can be taken' },
  { name: 'physics', text: 'Boxes fall and get pushed', needs: 'collision' },
  { name: 'pointer', text: 'A click adds a box', hint: 'Click to add a box.' },
  { name: 'tween', text: 'A jump stretches the player' },
  { name: 'camera', text: 'The view follows the player' },
  { name: 'howler', text: 'Jumps and coins make a sound' },
]
const OTHERS = PACKAGES.filter(({ name }) => ['scene', 'assets', 'actions', 'gamepad'].includes(name))

const enabled = ref(new Set(['keyboard']))
const getSize = (name: string): number => Number(PACKAGES.find(other => other.name === name)?.size ?? 0)
const total = computed(() => [...BASE, ...PARTS.filter(({ name }) => enabled.value.has(name))].reduce((sum, { name }) => sum + getSize(name), 0))
const hint = computed(() => PARTS.filter(({ name, hint }) => hint && enabled.value.has(name)).map(({ hint }) => hint).join(' ') || 'Turn on keyboard to play.')

const frame = ref<HTMLIFrameElement>()
const url = ref('')
const { send, error } = useGameFrame(frame)
const update = (): void => send({ type: 'ineka:parts', parts: [...enabled.value] })
onMounted(() => {
  url.value = withBase(`/play.html?touch=${encodeURIComponent('ArrowLeft ArrowRight Space')}`)
  update()
})

function toggle({ name, needs }: Part, isOn: boolean): void {
  const next = new Set(enabled.value)
  if (isOn) {
    next.add(name)
    if (needs)
      next.add(needs)
  }
  else {
    next.delete(name)
    for (const other of PARTS)
      other.needs === name && next.delete(other.name)
  }
  enabled.value = next
  update()
}
function getGuide(name: string): string {
  const [page, anchor] = PACKAGES.find(other => other.name === name)!.guide.split('#')
  return withBase(`/guide/${page}.html${anchor ? `#${anchor}` : ''}`)
}
</script>

<template>
  <div>
    <div class="grid overflow-hidden rounded-card bg-surface shadow-card lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div class="flex min-w-0 flex-col max-lg:border-b max-lg:border-line lg:border-e lg:border-line">
        <iframe v-if="url" ref="frame" :src="url" title="A game that can do more with each package" loading="lazy" class="block aspect-video w-full bg-[#1c1f2b]" />
        <div v-else class="aspect-video w-full bg-[#1c1f2b]" />
        <div class="flex flex-1 items-center justify-between gap-4 border-t border-line px-4 py-3 text-sm text-ink-2">
          <span aria-live="polite">{{ error || hint }}</span>
          <span class="shrink-0">Your game downloads <strong class="text-md font-semibold text-ink tabular-nums">{{ total.toFixed(1) }} kB</strong></span>
        </div>
      </div>
      <div class="flex flex-col">
        <ul class="flex-1">
          <li v-for="part in [...BASE, ...PARTS]" :key="part.name" class="border-b border-line-soft last:border-b-0">
            <component :is="PARTS.includes(part) ? 'label' : 'div'" class="flex min-h-11 items-center gap-3 px-4 py-1" :class="PARTS.includes(part) ? 'cursor-pointer hover:bg-hover' : ''">
              <span class="min-w-0 flex-1 text-sm leading-5">
                <span class="font-medium text-ink">{{ part.name }}</span>
                <span class="block text-xs text-ink-2">{{ part.text }}</span>
              </span>
              <span class="text-xs text-ink-2 tabular-nums">{{ getSize(part.name).toFixed(1) }} kB</span>
              <Switch size="sm" :disabled="!PARTS.includes(part)" :checked="!PARTS.includes(part) || enabled.has(part.name)" :label="`Use ${part.name}`" @update:checked="toggle(part, $event)" />
            </component>
          </li>
        </ul>
      </div>
    </div>
    <p class="mt-3 text-sm leading-6 text-ink-2">
      Compressed sizes. PixiJS adds 148 kB. Also available:
      <template v-for="(item, i) in OTHERS" :key="item.name">
        <a :href="getGuide(item.name)" class="font-medium text-ink underline decoration-line-strong underline-offset-4">{{ item.name }}</a>{{ i < OTHERS.length - 1 ? ', ' : '.' }}
      </template>
    </p>
  </div>
</template>
