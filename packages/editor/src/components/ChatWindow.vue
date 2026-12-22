<script setup lang="ts">
import type { MenuEntry } from './ui/menu'
import { PhArrowDown, PhNotePencil } from '@phosphor-icons/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { getChatRows } from '../lib/chat-rows'
import { MARGIN } from '../lib/floating'
import { suggestQuestions } from '../lib/suggestions'
import { useSession } from '../session'
import ChatComposer from './ChatComposer.vue'
import ChatPermission from './ChatPermission.vue'
import ChatQuestion from './ChatQuestion.vue'
import ChatSteps from './ChatSteps.vue'
import ChatText from './ChatText.vue'
import FloatingWindow from './FloatingWindow.vue'
import { Button } from './ui/button'
import { EmptyState } from './ui/empty-state'
import { Menu } from './ui/menu'
import { Shimmer } from './ui/shimmer'
import { Tooltip } from './ui/tooltip'

/** A conversation with a coding agent about the running game. */

const { settings, chat, engine, scene } = useSession()
const { link, state, isWaiting } = chat

const rows = computed(() => getChatRows(state.value?.entries ?? []))

const agent = computed(() => state.value?.agents.find(({ id }) => id === state.value!.agent))
const agentItems = computed<MenuEntry[]>(() => [{
  type: 'radio-group',
  name: 'agent',
  // It cannot change in the middle of a conversation.
  label: rows.value.length > 0 ? 'Start again with' : 'Talk to',
  value: agent.value?.id ?? '',
  closeOnSelect: true,
  items: (state.value?.agents ?? []).map(({ id, label }) => ({ value: id, label })),
}])

function chooseAgent(id: string): void {
  if (id !== agent.value?.id)
    link.value?.request({ type: 'reset', agent: id })
}

/** Read once the game has its nodes, and not again: they would change under the pointer. */
const questions = shallowRef<string[]>([])
watch([scene, () => rows.value.length === 0], ([, isEmpty], previous) => {
  if (isEmpty && (questions.value.length < 3 || !previous[1]))
    questions.value = suggestQuestions(chat.getSource())
}, { immediate: true })

const list = ref<HTMLElement>()
const composer = ref<InstanceType<typeof ChatComposer>>()
const isAtEnd = ref(true)

function onScroll(): void {
  const { scrollTop, clientHeight, scrollHeight } = list.value!
  isAtEnd.value = scrollHeight - scrollTop - clientHeight < 8
}
/** Follows what is new, unless someone went up to read. */
async function follow(): Promise<void> {
  await nextTick()
  if (isAtEnd.value && list.value)
    list.value.scrollTop = list.value.scrollHeight
}
function goToEnd(): void {
  isAtEnd.value = true
  void follow()
}
watch(state, follow)

// A longer message or a picture under it leaves less room.
const resize = new ResizeObserver(() => void follow())
onMounted(() => {
  void follow()
  resize.observe(list.value!)
})
onBeforeUnmount(() => resize.disconnect())
</script>

<template>
  <FloatingWindow id="chat" title="Chat" :initial="{ side: 'left', x: MARGIN, edge: 'top', y: MARGIN, width: 360, height: 460, isHeightFixed: true }" :min-width="280" :min-height="240" :max-width="720" @close="settings.windows.chat = false">
    <template #actions>
      <Menu v-if="state && state.agents.length > 1" :items="agentItems" placement="bottom-end" @radio-change="(_, value) => chooseAgent(value)">
        <template #trigger>
          <Button variant="ghost" size="xs" muted :aria-label="`Agent: ${agent?.label ?? 'none'}`">
            {{ agent?.label ?? 'Choose an agent' }}
          </Button>
        </template>
      </Menu>
      <span v-else-if="agent" class="me-1 truncate text-xs text-ink-2">{{ agent.label }}</span>
      <Tooltip content="New conversation">
        <Button variant="ghost" size="xs" square muted aria-label="New conversation" :disabled="rows.length === 0" @click="link?.request({ type: 'reset' })">
          <template #icon>
            <PhNotePencil data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
    </template>

    <div class="relative flex min-h-0 flex-1 flex-col">
      <div ref="list" role="log" aria-label="Conversation" tabindex="0" class="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-1" @scroll.passive="onScroll">
        <template v-for="row in rows" :key="row.id">
          <ChatQuestion v-if="row.kind === 'user'" :entry="row" />
          <ChatText v-else-if="row.kind === 'agent'" :text="row.text" />
          <ChatSteps v-else-if="row.kind === 'steps'" :steps="row.steps" />
          <ChatPermission v-else-if="row.kind === 'permission'" :entry="row" />
          <p v-else class="m-0 text-xs leading-5 wrap-anywhere whitespace-pre-wrap" :class="row.level === 'error' ? 'rounded-chip bg-red-tint px-2 py-1' : 'text-ink-2'">
            {{ row.text }}
          </p>
        </template>

        <p v-if="state === null" role="status" class="m-0 text-xs">
          <Shimmer>Waiting for the development server…</Shimmer>
        </p>
        <EmptyState v-else-if="state.unavailable !== null" size="block" class="m-auto" title="No agent to talk to" :hint="state.unavailable">
          <template #action>
            <p class="m-0 text-xs text-ink-2">
              You can still write here, and copy the message with its values for the agent that you use.
            </p>
          </template>
        </EmptyState>
        <div v-else-if="rows.length === 0" class="mt-auto flex flex-col gap-0.5 pb-1">
          <h3 class="m-0 pb-1 text-xs font-medium">
            Ask about {{ engine.context.view ? 'what you see' : 'the game' }}, or for a change
          </h3>
          <Button v-for="question in questions" :key="question" variant="ghost" size="xs" muted class="-mx-1.5 h-auto justify-start py-1 text-start leading-4 whitespace-normal" @click="composer?.write(question)">
            {{ question }}
          </Button>
        </div>
        <p v-else-if="state.status === 'working' && !isWaiting" role="status" class="m-0 text-xs">
          <Shimmer>Working…</Shimmer>
        </p>
      </div>
      <Tooltip v-if="!isAtEnd" content="Go to the end" placement="top">
        <Button variant="outline" size="xs" square class="absolute start-1/2 bottom-2 -translate-x-1/2" aria-label="Go to the end" @click="goToEnd">
          <template #icon>
            <PhArrowDown data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
    </div>
    <ChatComposer ref="composer" @send="goToEnd" />
  </FloatingWindow>
</template>
