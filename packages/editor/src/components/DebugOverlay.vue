<script setup lang="ts">
import type { NodeId } from '@ineka/engine'
import type { DebugColors } from '../lib/debug-layer'
import { NO_NODE, setWorldPosition, Transform } from '@ineka/engine'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { createLayers, DebugCanvas, getViewport } from '../lib/debug-layer'
import { getTopmost, pickNode } from '../lib/scene'
import { useSession } from '../session'

/** How close to a node that draws nothing a click has to be, in view units. */
const PICK_DISTANCE = 10

const { engine, settings, layers, ownLayers, selection, hovered, chat, select, refresh, onFrame } = useSession()
const { isPicking } = chat

const canvas = ref<HTMLCanvasElement>()
let stopDrawing: (() => void) | undefined

onMounted(() => {
  const styles = getComputedStyle(canvas.value!)
  const getColor = (name: string): string => styles.getPropertyValue(`--fndn-${name}`).trim()
  const colors: DebugColors = { accent: getColor('accent'), onAccent: getColor('on-accent'), green: getColor('green'), orange: getColor('orange'), red: getColor('red') }

  ownLayers.value = createLayers(colors)
  const debug = new DebugCanvas(canvas.value!, engine, colors)
  stopDrawing = onFrame(() => {
    const shown = settings.layers.flatMap(name => layers.value[name] ?? [])
    debug.draw(shown, selection.value, hovered.value)
  })
})
onBeforeUnmount(() => stopDrawing?.())

/** Where the pointer is in the game, in view and world coordinates. In 3D, the world has another point for each height. */
function locate(event: MouseEvent, height = 0): { x: number, y: number, world: { x: number, y: number } } {
  const view = engine.context.view!
  const viewport = getViewport(view)
  const x = (event.clientX - viewport.x) / viewport.width * view.width
  const y = (event.clientY - viewport.y) / viewport.height * view.height
  return { x, y, world: view.viewToWorld(x, y, height) }
}

interface Grab {
  node: NodeId
  hasMoved: boolean
  /** The one of the node under the pointer: the others follow it. */
  height: number
  /** From the pointer to the origin of each node, so that they do not jump when they are caught. */
  offsets: { id: NodeId, x: number, y: number }[]
}
let grab: Grab | null = null

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0 || !engine.context.view || isPicking.value)
    return
  const { x, y } = locate(event)
  const node = pickNode(engine, x, y, PICK_DISTANCE)

  if (event.shiftKey) {
    if (node !== NO_NODE)
      select(selection.value.includes(node) ? selection.value.filter(id => id !== node) : [...selection.value, node])
    return
  }
  // One of several selected nodes: they move together.
  if (!selection.value.includes(node))
    select(node === NO_NODE ? [] : [node])
  refresh()
  if (node === NO_NODE)
    return

  const { data } = engine.get(Transform)
  const moved = getTopmost(engine, selection.value).filter(id => engine.has(id, Transform))
  const height = engine.context.view.getHeight?.(node) ?? 0
  const { world } = locate(event, height)
  grab = { node, hasMoved: false, height, offsets: moved.map(id => ({ id, x: data.worldX[id] - world.x, y: data.worldY[id] - world.y })) }
  canvas.value!.setPointerCapture(event.pointerId)
}

/** Once the button is up: pressing it takes the focus away from the message. */
function onClick(event: MouseEvent): void {
  if (!isPicking.value || !engine.context.view)
    return
  const { x, y } = locate(event)
  const node = pickNode(engine, x, y, PICK_DISTANCE)
  if (node === NO_NODE)
    return
  isPicking.value = false
  hovered.value = []
  chat.askAbout([node])
}

function onPointerMove(event: PointerEvent): void {
  if (!engine.context.view)
    return
  const { x, y, world } = locate(event, grab?.height)
  if (!grab) {
    const node = pickNode(engine, x, y, PICK_DISTANCE)
    if (node !== (hovered.value[0] ?? NO_NODE))
      hovered.value = node === NO_NODE ? [] : [node]
    return
  }
  grab.hasMoved = true
  for (const offset of grab.offsets) {
    // The game may have destroyed it since.
    if (selection.value.includes(offset.id))
      setWorldPosition(engine, offset.id, world.x + offset.x, world.y + offset.y)
  }
}

function onPointerUp(): void {
  // A click on one of several selected nodes keeps only that one.
  if (grab && !grab.hasMoved && selection.value.length > 1)
    select([grab.node])
  grab = null
}
</script>

<template>
  <canvas
    ref="canvas"
    class="fixed touch-none"
    :class="[(settings.isSelecting || isPicking) && 'pointer-events-auto', isPicking ? 'cursor-crosshair' : 'cursor-default']"
    aria-hidden="true"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerleave="hovered = []"
    @pointerup="onPointerUp"
    @click="onClick"
    @pointercancel="grab = null"
  />
</template>
