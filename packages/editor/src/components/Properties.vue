<script setup lang="ts">
import type { TraitDefinition } from '@ineka/engine'
import type { MenuEntry } from './ui/menu'
import { addTrait, Name, removeTrait } from '@ineka/engine'
import { PhPlus, PhTrash, PhX } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { getNodeName } from '../lib/scene'
import { useSession } from '../session'
import AskButton from './AskButton.vue'
import TraitFields from './TraitFields.vue'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Menu } from './ui/menu'
import { Tooltip } from './ui/tooltip'

/** What the selected nodes are made of. With several nodes, what they have in common. */
const { engine, tick, selection, chat, attempt } = useSession()

const hasRoot = computed(() => selection.value.includes(engine.rootNode))
const name = computed(() => {
  void tick.value
  const [first, ...others] = selection.value.map(id => getNodeName(engine, id))
  return others.every(other => other === first) ? first : ''
})

const traits = computed(() => {
  void tick.value
  // The name is already the title.
  const visible = [...engine.traits].filter(({ def }) => def !== Name && !def.editor?.hidden)
  const shared = visible.filter(trait => selection.value.every(id => trait.hasNode(id)))
  return {
    withData: shared.filter(({ def }) => def.columns.length > 0),
    markers: shared.filter(({ def }) => def.columns.length === 0),
    missing: visible.filter(trait => !shared.includes(trait)),
    isPartial: visible.some(trait => !shared.includes(trait) && selection.value.some(id => trait.hasNode(id))),
  }
})
const missingItems = computed<MenuEntry[]>(() => traits.value.missing.map(({ def }) => ({ value: String(def.id), label: def.name })))

/** A trait of the selected nodes that cannot do without this one, if any. */
function getDependent(def: TraitDefinition<any>): TraitDefinition<any> | undefined {
  return [...engine.traits].find(other => other.def.requires.includes(def) && selection.value.some(id => other.hasNode(id)))?.def
}

function getRemoveLabel(def: TraitDefinition<any>): string {
  const dependent = getDependent(def)
  return dependent ? `${dependent.name} needs ${def.name}` : `Remove ${def.name}`
}

function add(id: string): void {
  const trait = traits.value.missing.find(({ def }) => String(def.id) === id)
  if (trait)
    attempt(() => selection.value.filter(node => !trait.hasNode(node)).forEach(node => addTrait(engine, node, trait.def)))
}

function remove(def: TraitDefinition<any>): void {
  attempt(() => selection.value.forEach(node => removeTrait(engine, node, def)))
}

function rename(value: string): void {
  attempt(() => {
    for (const node of selection.value) {
      addTrait(engine, node, Name)
      engine.get(Name).data.value[node] = value
    }
  })
}

const element = ref<HTMLElement>()
defineExpose({
  /** Starts renaming, from the list. */
  focusName: () => element.value?.querySelector<HTMLInputElement>('[data-name] input, input[data-name]')?.select(),
})
</script>

<template>
  <section ref="element" aria-label="Properties" class="flex min-h-20 shrink-[1000] grow flex-col gap-3 overflow-auto px-3 pt-2 pb-3">
    <div class="flex items-center gap-2">
      <h2 v-if="hasRoot" class="min-w-0 flex-1 truncate text-xs font-medium">
        {{ name || 'Mixed' }}
      </h2>
      <Input v-else data-name size="xs" variant="ghost" class="-ms-1.5 min-w-0 flex-1 font-medium" aria-label="Name" autocomplete="off" :value="name" :placeholder="name ? '' : 'Mixed'" @input="rename" />
      <span class="shrink-0 text-xs text-ink-2 tabular-nums">{{ selection.length > 1 ? `${selection.length} nodes` : `#${selection[0]}` }}</span>
      <AskButton class="-me-1" :label="selection.length > 1 ? 'Ask about these nodes' : 'Ask about this node'" @ask="chat.askAbout(selection)" />
    </div>

    <section v-for="trait in traits.withData" :key="trait.def.id" :aria-label="trait.def.name" class="group/trait">
      <div class="flex h-6 items-center justify-between">
        <h3 class="truncate text-xs font-medium">
          {{ trait.def.name }}
        </h3>
        <span class="-me-1 flex opacity-0 motion-colors-fast group-focus-within/trait:opacity-100 group-hover/trait:opacity-100 pointer-coarse:opacity-100">
          <AskButton :label="`Ask about ${trait.def.name}`" @ask="chat.askAbout(selection, `.${trait.def.name}`)" />
          <Tooltip :content="getRemoveLabel(trait.def)" placement="left">
            <!-- The tooltip says why it is disabled, and a disabled button has no hover. -->
            <span>
              <Button variant="ghost" size="xs" square muted :aria-label="getRemoveLabel(trait.def)" :disabled="getDependent(trait.def) !== undefined" @click="remove(trait.def)">
                <template #icon>
                  <PhTrash data-slot="icon" weight="bold" />
                </template>
              </Button>
            </span>
          </Tooltip>
        </span>
      </div>
      <TraitFields :trait="trait" :nodes="selection" />
    </section>

    <div class="flex flex-wrap items-center gap-1">
      <Button v-for="{ def } in traits.markers" :key="def.id" variant="secondary" size="xs" :aria-label="getRemoveLabel(def)" :disabled="getDependent(def) !== undefined" @click="remove(def)">
        {{ def.name }}
        <template #trailingIcon>
          <PhX data-slot="icon" weight="bold" />
        </template>
      </Button>
      <Menu v-if="missingItems.length > 0" placement="bottom-start" :items="missingItems" @select="add">
        <template #trigger>
          <Button variant="ghost" size="xs" muted>
            <template #icon>
              <PhPlus data-slot="icon" weight="bold" />
            </template>
            Add trait
          </Button>
        </template>
      </Menu>
    </div>
    <p v-if="traits.isPartial" class="m-0 text-xs text-ink-2">
      Traits that only some of these nodes have are not shown.
    </p>
  </section>
</template>
