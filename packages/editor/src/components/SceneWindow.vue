<script setup lang="ts">
import type { NodeId } from '@ineka/engine'
import type { SceneGroup, SceneNode } from '../lib/scene'
import type { TreeViewNode } from './ui/tree-view'
import { addChild, createNode, destroyNode, Name, NO_NODE, Transform } from '@ineka/engine'
import { saveScene } from '@ineka/scene'
import { PhCheck, PhCircleDashed, PhCopy, PhMagnifyingGlass, PhPlus, PhSelection, PhSquare, PhSquaresFour, PhTrash } from '@phosphor-icons/vue'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { MARGIN } from '../lib/floating'
import { getTopmost, groupNodes } from '../lib/scene'
import { useSession } from '../session'
import FloatingWindow from './FloatingWindow.vue'
import Properties from './Properties.vue'
import { Button } from './ui/button'
import { EmptyState } from './ui/empty-state'
import { InputGroup } from './ui/input-group'
import { Tooltip } from './ui/tooltip'
import { TreeView } from './ui/tree-view'

/** The nodes, and right under them the properties of the ones that are selected. */

/** How far the pointer moves before a press on a row becomes a drag, in pixels. */
const DRAG_DISTANCE = 5
const MIN_LIST_HEIGHT = 72
const RESIZE_STEP = 24

const { engine, scene, selection, selected, hovered, filter, settings, select, attempt } = useSession()

/** What a node is, at a glance: something drawn, only a place, or only data. */
function getIcon({ id, isDrawn }: SceneNode): typeof PhSquare {
  if (isDrawn)
    return PhSquare
  return engine.has(id, Transform) ? PhSelection : PhCircleDashed
}

const tree = computed(() => {
  const groups = new Map<string, SceneGroup>()

  function toItem(node: SceneNode, label: string = node.label): TreeViewNode {
    const children = toItems(node.id, node.children)
    if (node.hidden > 0)
      children.push({ value: `more-${node.id}`, label: `${node.hidden} more`, disabled: true })
    return { value: String(node.id), label, icon: getIcon(node), children: children.length > 0 ? children : undefined }
  }

  function toItems(parent: NodeId, nodes: readonly SceneNode[]): TreeViewNode[] {
    // What a search has found is shown one by one.
    const rows = filter.value ? nodes : groupNodes(parent, nodes)
    return rows.map((row) => {
      if (!('nodes' in row))
        return toItem(row)
      groups.set(row.key, row)
      return { value: row.key, label: `${row.label} (${row.nodes.length})`, icon: PhSquaresFour, children: row.nodes.map(node => toItem(node, `${node.label} ${node.id}`)) }
    })
  }

  return { items: toItems(NO_NODE, scene.value), groups }
})

/** The nodes of a row: one, or all the ones of a group. */
function getRowNodes(value: string | undefined): NodeId[] {
  const group = tree.value.groups.get(value ?? '')
  if (group)
    return group.nodes.map(({ id }) => id)
  return value && Number.isInteger(Number(value)) ? [Number(value)] : []
}

const root = String(engine.rootNode)
if (settings.expanded.length === 0)
  settings.expanded = [root]
/** Everything found by a search is shown. */
const expanded = computed({
  get: () => {
    if (!filter.value)
      return settings.expanded
    const branches: string[] = []
    const visit = (item: TreeViewNode): void => {
      if (item.children) {
        branches.push(item.value)
        item.children.forEach(visit)
      }
    }
    tree.value.items.forEach(visit)
    return branches
  },
  set: (value) => {
    if (!filter.value)
      settings.expanded = value
  },
})

/** The last selection made here: its rows are already in view. */
let selectedHere: readonly NodeId[] = []

/** The selected rows. A group is selected when all its nodes are, and selecting it selects them. */
const rows = computed({
  get: () => {
    const ids = new Set(selection.value)
    const groups = [...tree.value.groups.values()].filter(({ nodes }) => nodes.every(({ id }) => ids.has(id)))
    return [...groups.map(({ key }) => key), ...selection.value.map(String)]
  },
  set: (next) => {
    const previous = next.length > 1 ? rows.value : []
    const ids = new Set(next.flatMap(value => previous.includes(value) && tree.value.groups.has(value) ? [] : getRowNodes(value)))
    for (const value of previous) {
      if (tree.value.groups.has(value) && !next.includes(value))
        getRowNodes(value).forEach(id => ids.delete(id))
    }
    selectedHere = [...ids]
    select(selectedHere)
  },
})

/** The rows to open to reach one. */
function findPath(items: readonly TreeViewNode[], value: string): string[] | null {
  for (const item of items) {
    if (item.value === value)
      return []
    const path = item.children && findPath(item.children, value)
    if (path)
      return [item.value, ...path]
  }
  return null
}

function getRowSelector(value: string): string {
  return ['branch-control', 'item'].map(part => `[data-part="${part}"][data-value="${CSS.escape(value)}"]`).join()
}

// A node selected in the game has to be visible here.
const list = ref<HTMLElement>()
watch(selection, async (ids, previous) => {
  const isHere = ids.length === selectedHere.length && ids.every((id, index) => id === selectedHere[index])
  if (isHere || !ids.some(id => !previous?.includes(id)))
    return
  const value = String(ids.at(-1))
  settings.expanded = [...new Set([...settings.expanded, ...findPath(tree.value.items, value) ?? []])]
  await nextTick()
  list.value?.querySelector(getRowSelector(value))?.scrollIntoView({ block: 'nearest' })
}, { immediate: true })

function create(): void {
  attempt(() => {
    const parent = selected.value === NO_NODE ? engine.rootNode : selected.value
    const node = createNode(engine, [Name({ value: 'New node' }), Transform()])
    addChild(engine, parent, node)
    select([node])
  })
}

const canDestroy = computed(() => selection.value.some(id => id !== engine.rootNode))

function destroy(): void {
  attempt(() => {
    for (const id of getTopmost(engine, selection.value.filter(id => id !== engine.rootNode)))
      destroyNode(engine, id)
  })
}

const isCopied = ref(false)

/** What the changes made here are for: keep them, as data that `loadScene` can read. */
async function copy(): Promise<void> {
  try {
    const root = selected.value === NO_NODE ? engine.rootNode : selected.value
    await navigator.clipboard.writeText(JSON.stringify(saveScene(engine, root), null, 2))
    isCopied.value = true
    setTimeout(() => isCopied.value = false, 1500)
  }
  catch (error) {
    attempt(() => {
      throw error
    })
  }
}

function getRow(event: Event): string | undefined {
  return (event.target as Element).closest<HTMLElement>('[data-part="branch-control"], [data-part="item"]')?.dataset.value
}

/** The caret opens a branch, the rest of the row selects it: a click never does both. */
function onClick(event: MouseEvent): void {
  const value = getRow(event)
  if (!value || !(event.target as Element).closest('[data-slot="tree-view-caret"]'))
    return
  event.stopPropagation()
  settings.expanded = settings.expanded.includes(value) ? settings.expanded.filter(other => other !== value) : [...settings.expanded, value]
}

const properties = ref<InstanceType<typeof Properties>>()

let pressed: { nodes: NodeId[], x: number, y: number } | null = null
const dragged = ref<NodeId[]>([])
const target = ref(NO_NODE)

/** A row that takes nodes: a group is not a node. */
function getTarget(event: PointerEvent): NodeId {
  const value = getRow(event)
  return value !== undefined && !tree.value.groups.has(value) ? getRowNodes(value)[0] ?? NO_NODE : NO_NODE
}

function onPointerDown(event: PointerEvent): void {
  const nodes = event.button === 0 ? getRowNodes(getRow(event)) : []
  if (nodes.length === 0 || nodes.includes(engine.rootNode)) {
    pressed = null
    return
  }
  // One of several selected rows moves with the other ones.
  const isSelected = nodes.every(id => selection.value.includes(id)) && !selection.value.includes(engine.rootNode)
  pressed = { nodes: isSelected ? getTopmost(engine, selection.value) : nodes, x: event.clientX, y: event.clientY }
}

function onPointerMove(event: PointerEvent): void {
  if (!pressed)
    return
  if (event.buttons === 0)
    return cancelDrag()
  if (dragged.value.length === 0 && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > DRAG_DISTANCE)
    dragged.value = pressed.nodes
  if (dragged.value.length > 0)
    target.value = getTarget(event)
}

function onPointerUp(): void {
  const [children, parent] = [dragged.value, target.value]
  cancelDrag()
  if (children.length === 0 || parent === NO_NODE || children.includes(parent))
    return
  attempt(() => {
    children.forEach(child => addChild(engine, parent, child))
    settings.expanded = [...new Set([...settings.expanded, String(parent)])]
  })
}

function cancelDrag(): void {
  pressed = null
  dragged.value = []
  target.value = NO_NODE
}

const isPointerHere = ref(false)

function onPointerOver(event: PointerEvent): void {
  isPointerHere.value = true
  hovered.value = getRowNodes(getRow(event))
}

function onPointerLeave(): void {
  isPointerHere.value = false
  hovered.value = []
  cancelDrag()
}
onBeforeUnmount(onPointerLeave)

/** The row of a node, or the closed one it is in. */
function getVisibleRow(id: NodeId): string {
  const path = findPath(tree.value.items, String(id)) ?? []
  return path.find(value => !expanded.value.includes(value)) ?? String(id)
}

/** The rows belong to the tree component: these rules follow the ones to point out. */
const rowStyle = computed(() => {
  if (target.value !== NO_NODE && !dragged.value.includes(target.value))
    return `:is(${getRowSelector(String(target.value))}) { box-shadow: inset 0 0 0 1px var(--fndn-accent); border-radius: var(--fndn-radius-chip); }`
  if (!isPointerHere.value && hovered.value.length > 0)
    return `:is(${getRowSelector(getVisibleRow(hovered.value[0]))})::before { background: var(--fndn-hover); }`
  return ''
})

const listBox = ref<HTMLElement>()

function resizeList(height: number): void {
  settings.listHeight = Math.round(Math.max(MIN_LIST_HEIGHT, Math.min(height, window.innerHeight * 0.6)))
}

function startResize(event: PointerEvent): void {
  if (event.button !== 0)
    return
  event.preventDefault()
  const divider = event.currentTarget as HTMLElement
  const height = listBox.value!.offsetHeight
  const controller = new AbortController()
  divider.setPointerCapture(event.pointerId)
  divider.addEventListener('pointermove', move => resizeList(height + move.clientY - event.clientY), { signal: controller.signal })
  divider.addEventListener('lostpointercapture', () => controller.abort(), { signal: controller.signal })
}

function resizeWithKeys(event: KeyboardEvent): void {
  const direction = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
  if (direction === 0)
    return
  event.preventDefault()
  resizeList(settings.listHeight + direction * RESIZE_STEP)
}

function close(): void {
  settings.windows.scene = false
  select([])
}
</script>

<template>
  <FloatingWindow id="scene" title="Scene" :initial="{ side: 'right', x: MARGIN, edge: 'top', y: MARGIN, width: 264, height: 640 }" :min-width="232" :min-height="200" :max-width="520" @close="close" @keydown.escape="select([])">
    <template #actions>
      <Tooltip :content="isCopied ? 'Copied' : selected === NO_NODE ? 'Copy the scene as JSON' : 'Copy the node as JSON'">
        <Button variant="ghost" size="xs" square muted :aria-label="isCopied ? 'Copied' : 'Copy as JSON'" @click="copy">
          <template #icon>
            <component :is="isCopied ? PhCheck : PhCopy" data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
      <Tooltip content="Add a child node">
        <Button variant="ghost" size="xs" square muted aria-label="Add a child node" @click="create">
          <template #icon>
            <PhPlus data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
      <Tooltip :content="selection.length > 1 ? `Destroy ${selection.length} nodes` : 'Destroy the node'" shortcut="Del">
        <Button variant="ghost" size="xs" square muted aria-label="Destroy the selected nodes" :disabled="!canDestroy" @click="destroy">
          <template #icon>
            <PhTrash data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
    </template>

    <div class="shrink-0 px-2 pb-1.5">
      <InputGroup v-model:value="filter" size="xs" variant="subtle" type="search" placeholder="Name or ID" aria-label="Filter the nodes">
        <template #start>
          <PhMagnifyingGlass data-slot="icon" weight="bold" aria-hidden="true" />
        </template>
      </InputGroup>
    </div>
    <div ref="listBox" class="flex min-h-18 shrink flex-col" :style="{ maxHeight: `${settings.listHeight}px` }">
      <div
        ref="list"
        class="min-h-0 overflow-auto px-1.5 pb-2 select-none"
        :class="dragged.length > 0 && 'cursor-grabbing'"
        @click.capture="onClick"
        @dblclick="properties?.focusName()"
        @keydown.delete="destroy"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerover="onPointerOver"
        @pointerup="onPointerUp"
        @pointerleave="onPointerLeave"
        @pointercancel="cancelDrag"
      >
        <component is="style" v-if="rowStyle">
          {{ rowStyle }}
        </component>
        <!-- Clipped: the highlight of a row that is gone would make the list longer than it is. -->
        <TreeView
          v-if="tree.items.length > 0"
          v-model:expanded-value="expanded"
          v-model:selected-value="rows"
          class="overflow-y-clip [&_[role=treeitem]]:scroll-my-2"
          size="xs"
          selection-mode="multiple"
          :expand-on-click="false"
          :items="tree.items"
          aria-label="Nodes"
        />
        <EmptyState v-else align="center" title="No node matches" />
      </div>
    </div>

    <div
      v-if="selection.length > 0"
      role="separator"
      tabindex="0"
      aria-orientation="horizontal"
      aria-label="Height of the list"
      :aria-valuenow="settings.listHeight"
      class="relative h-px shrink-0 cursor-ns-resize touch-none bg-line before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']"
      @pointerdown="startResize"
      @keydown="resizeWithKeys"
    />
    <Properties v-if="selection.length > 0" ref="properties" />
    <p v-else class="m-0 shrink-0 border-t border-line px-3 py-2.5 text-xs text-ink-2">
      Select a node here or in the game to see its properties.
    </p>
  </FloatingWindow>
</template>
