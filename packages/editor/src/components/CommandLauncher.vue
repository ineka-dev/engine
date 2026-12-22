<script setup lang="ts">
import type { WindowId } from '../lib/settings'
import type { CommandPaletteItem } from './ui/command-palette'
import { Name } from '@ineka/engine'
import { PhArrowCounterClockwise, PhCursorClick, PhGauge, PhPause, PhPlay, PhSelection, PhSidebarSimple, PhSkipForward, PhStack, PhTerminalWindow, PhWrench } from '@phosphor-icons/vue'
import { shallowRef, watch } from 'vue'
import { getCommandLabel, getUsage, getWords } from '../lib/commands'
import { useSession } from '../session'
import { CommandPalette } from './ui/command-palette'

/** Every command of the game and of the editor, and every node by its name, in one list. */
type Entry = CommandPaletteItem & { run: () => void }

const MAX_NODES = 200
const MAX_RECENT = 3
const SPEEDS = [0.25, 0.5, 1, 2]

const session = useSession()
const { engine, settings, layers, isPaletteOpen } = session

// Read when it opens: a closed palette costs nothing to the game.
const entries = shallowRef<Entry[]>([])
watch(isPaletteOpen, (isOpen) => {
  if (isOpen) {
    session.refresh()
    entries.value = sortEntries([...getGameEntries(), ...getEditorEntries(), ...getNodeEntries()])
  }
}, { flush: 'sync' })

/** The commands of the console come after the actions of the editor: "console" is first a window. */
function sortEntries(list: Entry[]): Entry[] {
  const isLast = ({ value, group }: Entry): boolean => group === 'Editor' && value.startsWith('command:')
  return [...list.filter(({ group }) => group !== 'Editor' && group !== 'Nodes'), ...list.filter(entry => entry.group === 'Editor' && !isLast(entry)), ...list.filter(isLast), ...list.filter(({ group }) => group === 'Nodes')]
}

function getGameEntries(): Entry[] {
  // The palette is already the list of the commands.
  const commands = [...session.getCommands().values()].filter(({ name, group }) => name !== 'help' || group !== 'Editor')
  return commands.map(command => ({
    value: `command:${command.name}`,
    label: getCommandLabel(command),
    group: command.group ?? 'Game',
    meta: getUsage(command),
    keywords: [command.name, getWords(command.name)],
    icon: PhTerminalWindow,
    run: () => session.launch(command),
  }))
}

function getEditorEntries(): Entry[] {
  const { isPaused } = engine
  const windows: Partial<Record<WindowId, string>> = { scene: 'Scene', console: 'Console', performance: 'Performance', ...session.chat.link.value && { chat: 'Chat' } }
  const list: (Omit<Entry, 'value' | 'group'> & { value?: string })[] = [
    { value: 'pause', label: isPaused ? 'Resume the game' : 'Pause the game', keywords: ['play', 'stop', 'time'], icon: isPaused ? PhPlay : PhPause, run: session.togglePause },
    ...isPaused ? [{ label: 'Run one step', keywords: ['frame', 'next'], icon: PhSkipForward, run: () => engine.stepOnce() }] : [],
    ...(Object.keys(windows) as WindowId[]).map((id) => {
      const isShown = settings.isOpen && settings.windows[id]
      return {
        value: `window:${id}`,
        label: `${isShown ? 'Close' : 'Open'} ${windows[id]}`,
        keywords: ['window', 'panel', ...id === 'chat' ? ['agent', 'ask', 'ai'] : []],
        icon: PhSidebarSimple,
        run: () => isShown ? settings.windows[id] = false : session.reveal(id),
      }
    }),
    ...SPEEDS.filter(speed => speed !== engine.time.scale).map(speed => ({ label: speed === 1 ? 'Normal speed' : `Speed ${speed}×`, keywords: ['speed', 'time', 'slow', 'fast'], icon: PhGauge, run: () => session.setSpeed(speed) })),
    // They only show while the editor is open.
    ...settings.isOpen
      ? [
          { value: 'select-tool', label: settings.isSelecting ? 'Give the mouse to the game' : 'Select nodes with the mouse', keywords: ['select', 'tool'], icon: PhCursorClick, run: () => settings.isSelecting = !settings.isSelecting },
          ...Object.keys(layers.value).map((name) => {
            const isShown = settings.layers.includes(name)
            return { value: `layer:${name}`, label: `${isShown ? 'Hide' : 'Show'} ${name.toLowerCase()}`, keywords: ['layer', 'debug'], icon: PhStack, run: () => session.setLayer(name, !isShown) }
          }),
        ]
      : [],
    ...settings.isOpen ? [{ label: 'Reset the windows', keywords: ['layout', 'position', 'size'], icon: PhArrowCounterClockwise, run: session.resetLayout }] : [],
    { label: 'Forget the settings of the editor', keywords: ['reset', 'storage', 'default'], icon: PhArrowCounterClockwise, run: session.resetSettings },
    { value: 'editor', label: settings.isOpen ? 'Close the editor' : 'Open the editor', icon: PhWrench, run: () => settings.isOpen = !settings.isOpen },
  ]
  return list.map(entry => ({ ...entry, value: `editor:${entry.value ?? entry.label}`, group: 'Editor' }))
}

/** Nodes with the same name are one entry, which selects all of them. */
function getNodeEntries(): Entry[] {
  const names = new Map<string, number[]>()
  const query = engine.query(Name)
  const { value } = engine.get(Name).data
  for (let index = 0; index < query.activeNodeCount; index++) {
    const id = query.activeNodes[index]
    const name = value[id]
    if (!name)
      continue
    const ids = names.get(name)
    if (ids)
      ids.push(id)
    else if (names.size < MAX_NODES)
      names.set(name, [id])
  }
  return Array.from(names, ([name, ids]) => ({
    value: `node:${name}`,
    label: name,
    group: 'Nodes',
    meta: ids.length > 1 ? `${ids.length} nodes` : `#${ids[0]}`,
    icon: PhSelection,
    run() {
      const current = ids.filter(id => engine.has(id, Name) && engine.get(Name).data.value[id] === name)
      session.select(current)
      session.reveal('scene')
    },
  }))
}

function onSelect(value: string): void {
  settings.recent = [value, ...settings.recent.filter(other => other !== value)].slice(0, MAX_RECENT)
  session.attempt(() => entries.value.find(entry => entry.value === value)?.run())
}
</script>

<template>
  <CommandPalette
    v-model:open="isPaletteOpen"
    :items="entries"
    :recent="settings.recent"
    :hotkey="false"
    :limit="12"
    placeholder="Search commands and nodes…"
    empty-hint="Try another word, or the name of a node."
    @select="onSelect"
  />
</template>
