<script setup lang="ts">
import { EnvironmentProvider } from '@ark-ui/vue/environment'
import { PhWrench } from '@phosphor-icons/vue'
import { computed } from 'vue'
import { useSession } from '../session'
import ChatWindow from './ChatWindow.vue'
import CommandLauncher from './CommandLauncher.vue'
import ConsoleWindow from './ConsoleWindow.vue'
import DebugOverlay from './DebugOverlay.vue'
import Notices from './Notices.vue'
import PerformanceWindow from './PerformanceWindow.vue'
import SceneWindow from './SceneWindow.vue'
import Toolbar from './Toolbar.vue'
import { Button } from './ui/button'
import { Tooltip } from './ui/tooltip'

const props = defineProps<{ shadow: ShadowRoot, hotkey: string, paletteHotkey: string | false }>()

const { settings, logs, desk, chat } = useSession()
const { link, isWaiting } = chat
const getRootNode = (): ShadowRoot => props.shadow

const hasErrors = computed(() => logs.entries.value.some(entry => entry.level === 'error'))
</script>

<template>
  <EnvironmentProvider :value="getRootNode">
    <template v-if="settings.isOpen">
      <DebugOverlay />
      <span
        v-for="{ axis, at } in desk.guides.value"
        :key="`${axis}${at}`"
        data-slot="guide"
        class="fixed z-3 bg-accent"
        :class="axis === 'x' ? 'inset-y-0 w-px' : 'inset-x-0 h-px'"
        :style="{ [axis === 'x' ? 'left' : 'top']: `${at}px` }"
      />
      <TransitionGroup name="editor-window">
        <SceneWindow v-if="settings.windows.scene" key="scene" />
        <ConsoleWindow v-if="settings.windows.console" key="console" />
        <PerformanceWindow v-if="settings.windows.performance" key="performance" />
        <ChatWindow v-if="link && settings.windows.chat" key="chat" />
      </TransitionGroup>
      <Notices v-if="!settings.windows.console" />
      <Toolbar :hotkey="hotkey" :palette-hotkey="paletteHotkey" />
    </template>

    <div v-else class="pointer-events-auto fixed end-3 bottom-3 opacity-60 motion-colors-fast focus-within:opacity-100 hover:opacity-100">
      <Tooltip :content="hasErrors ? 'Open the editor: the game has errors' : isWaiting ? 'Open the editor: the agent asks something' : 'Open the editor'" :shortcut="hotkey" placement="left">
        <Button size="sm" square aria-label="Open the editor" class="relative" @click="settings.isOpen = true">
          <template #icon>
            <PhWrench data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
      <span v-if="hasErrors || isWaiting" class="pointer-events-none absolute -end-1 -top-1 size-2.5 rounded-pill" :class="hasErrors ? 'bg-red' : 'bg-accent'" />
    </div>

    <CommandLauncher />
  </EnvironmentProvider>
</template>
