<script setup lang="ts">
import type { ReferenceCompletion, ReferenceSuggestion } from '../lib/references'
import { PhArrowUp, PhCamera, PhCheck, PhCopy, PhCrosshair, PhStop, PhX } from '@phosphor-icons/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRef, watch } from 'vue'
import { buildMessage, completeReference, explainReference, findReferences, writeMessage } from '../lib/references'
import { captureScreen } from '../lib/screenshot'
import { useSession } from '../session'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Toggle } from './ui/toggle'
import { Tooltip } from './ui/tooltip'

/** Where a message is written. An `@` points at something of the game. */
const emit = defineEmits<{ send: [] }>()

const MAX_IMAGES = 4

const { engine, settings, tick, hovered, chat, attempt } = useSession()
const { link, state, images, insertion, isPicking } = chat

const draft = toRef(settings, 'chatDraft')
const isWorking = computed(() => state.value?.status === 'working')
const isReady = computed(() => state.value !== null && state.value.unavailable === null)
const isSending = ref(false)
const canSend = computed(() => isReady.value && !isWorking.value && !isSending.value && draft.value.trim() !== '')

const element = ref<HTMLElement>()
const list = ref<HTMLElement>()
const getField = (): HTMLTextAreaElement => element.value!.querySelector('textarea')!

const completion = ref<ReferenceCompletion | null>(null)
const highlighted = ref(0)
const isListOpen = computed(() => completion.value !== null && completion.value.suggestions.length > 0)
const suggestion = computed(() => completion.value?.suggestions[highlighted.value])

// What is about to be chosen shows in the game.
watch(suggestion, (current, previous) => {
  if (current || previous)
    hovered.value = current?.nodes ?? []
})

/** What the message points at and that is not there: it is sent as plain text. */
const problem = computed(() => {
  // Once per second: the game may still be loading, or have changed.
  void Math.floor(tick.value / 10)
  if (completion.value || !draft.value.includes('@'))
    return null
  const source = chat.getSource()
  for (const { label } of findReferences(draft.value)) {
    const reason = explainReference(label, source)
    if (reason)
      return `${label} stays as text. ${reason}`
  }
  return null
})

function close(): void {
  completion.value = null
}

function update(): void {
  completion.value = completeReference(draft.value, getField().selectionStart, chat.getSource())
  highlighted.value = 0
}

async function write(text: string, cursor: number = text.length): Promise<void> {
  draft.value = text
  await nextTick()
  getField().focus()
  getField().setSelectionRange(cursor, cursor)
}

/** Writes a text in place of what is between two positions. */
function insert(text: string, start: number, end: number): Promise<void> {
  return write(draft.value.slice(0, start) + text + draft.value.slice(end), start + text.length)
}

async function accept({ insert: text }: ReferenceSuggestion): Promise<void> {
  await insert(text, completion.value!.from, getField().selectionStart)
  // `system:` is only the start of a reference.
  if (text.endsWith(':'))
    update()
  else
    close()
}

async function move(step: number): Promise<void> {
  const { length } = completion.value!.suggestions
  highlighted.value = (highlighted.value + step + length) % length
  await nextTick()
  list.value?.children[highlighted.value]?.scrollIntoView({ block: 'nearest' })
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
    return
  const current = isListOpen.value ? suggestion.value : undefined
  switch (event.key) {
    case 'Enter':
      if (event.shiftKey)
        return
      if (current)
        void accept(current)
      else
        void send()
      break
    case 'Tab':
      if (!current || event.shiftKey)
        return
      void accept(current)
      break
    case 'Escape':
      if (!current)
        return
      close()
      break
    case 'ArrowUp':
    case 'ArrowDown':
      if (!current)
        return
      void move(event.key === 'ArrowUp' ? -1 : 1)
      break
    default:
      return
  }
  event.preventDefault()
}

async function send(): Promise<void> {
  if (!canSend.value)
    return
  isSending.value = true
  close()
  const { text, references } = buildMessage(draft.value.trim(), chat.getSource())
  const pictures = [...images.value]
  if (references.some(({ kind }) => kind === 'screen')) {
    const picture = await captureScreen(engine)
    if (picture)
      pictures.push(picture)
  }
  link.value?.request({ type: 'send', message: { text, references, ...pictures.length > 0 && { images: pictures } } })
  draft.value = ''
  images.value = []
  isSending.value = false
  emit('send')
}

/** Of the moment it is asked for, and not of the moment the message is sent. */
async function addPicture(): Promise<void> {
  const picture = await captureScreen(engine)
  attempt(() => {
    if (!picture)
      throw new Error('There is no picture to take: the game does not draw anything at the moment')
    images.value = [...images.value, picture].slice(-MAX_IMAGES)
  })
  getField().focus()
}

const isCopied = ref(false)

/** For an agent that does not see the game. */
async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(writeMessage(buildMessage(draft.value.trim(), chat.getSource())))
    isCopied.value = true
    setTimeout(() => isCopied.value = false, 1500)
  }
  catch (error) {
    attempt(() => {
      throw error
    })
  }
}

function takeInsertion(): void {
  if (!insertion.value)
    return
  const text = insertion.value
  insertion.value = ''
  close()
  const { selectionStart, selectionEnd } = getField()
  const isGlued = /\S$/.test(draft.value.slice(0, selectionStart))
  void insert(isGlued ? ` ${text}` : text, selectionStart, selectionEnd)
}
watch(insertion, takeInsertion)

/** The keyboard may be in the game while a node is chosen there. */
function cancelPicking(event: KeyboardEvent): void {
  if (!isPicking.value || event.key !== 'Escape')
    return
  event.preventDefault()
  event.stopImmediatePropagation()
  isPicking.value = false
  getField().focus()
}
window.addEventListener('keydown', cancelPicking, true)

onMounted(() => {
  const { length } = draft.value
  getField().setSelectionRange(length, length)
  if (!chat.isRestored || settings.isChatFocused)
    getField().focus()
  chat.isRestored = false
  takeInsertion()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', cancelPicking, true)
  isPicking.value = false
  settings.isChatFocused = false
  hovered.value = []
})

defineExpose({ write })
</script>

<template>
  <div ref="element" class="relative shrink-0 p-1.5">
    <ul
      v-if="isListOpen"
      id="editor-references"
      ref="list"
      role="listbox"
      aria-label="References"
      class="absolute inset-x-1.5 bottom-full z-1 max-h-48 overflow-y-auto overscroll-contain rounded-card bg-surface p-1 font-mono text-xs shadow-raised"
    >
      <li
        v-for="(item, index) in completion!.suggestions"
        :id="`editor-reference-${index}`"
        :key="item.insert"
        role="option"
        :aria-selected="index === highlighted"
        class="flex cursor-pointer items-baseline gap-3 rounded-chip px-2 py-0.75"
        :class="index === highlighted && 'bg-hover-2'"
        @pointermove="highlighted = index"
        @pointerdown.prevent
        @click="accept(item)"
      >
        <span class="max-w-[70%] shrink-0 truncate" :title="item.label">{{ item.label }}</span>
        <span class="min-w-0 flex-1 truncate text-end text-ink-2" :title="item.detail">{{ item.detail }}</span>
      </li>
    </ul>

    <ul v-if="images.length > 0" aria-label="Pictures" class="m-0 mb-1.5 flex list-none flex-wrap gap-1.5 p-0">
      <li v-for="(image, index) in images" :key="image.data.length + index" class="group/picture relative">
        <img :src="`data:${image.mimeType};base64,${image.data}`" alt="The game" class="block h-12 max-w-24 rounded-chip object-cover">
        <Button variant="secondary" size="xs" square class="absolute -end-1 -top-1 size-4 min-h-4 bg-surface" aria-label="Remove the picture" @click="images = images.filter(other => other !== image)">
          <template #icon>
            <PhX data-slot="icon" weight="bold" class="size-2.5" />
          </template>
        </Button>
      </li>
    </ul>

    <Textarea
      v-model:value="draft"
      size="sm"
      variant="subtle"
      class="max-h-40 min-h-14"
      :placeholder="isPicking ? 'Click a node in the game' : 'Ask about the game, @ for a node or a value'"
      aria-label="Message"
      role="combobox"
      aria-autocomplete="list"
      aria-haspopup="listbox"
      :aria-expanded="isListOpen"
      :aria-controls="isListOpen ? 'editor-references' : undefined"
      :aria-activedescendant="isListOpen ? `editor-reference-${highlighted}` : undefined"
      :aria-describedby="problem ? 'editor-reference-problem' : undefined"
      autocomplete="off"
      enterkeyhint="send"
      @input="nextTick(update)"
      @keydown="onKeyDown"
      @focus="settings.isChatFocused = true"
      @blur="close(), settings.isChatFocused = false"
    />
    <p v-if="problem" id="editor-reference-problem" class="m-0 px-2 pt-1 text-xs text-ink-2">
      {{ problem }}
    </p>

    <div class="flex items-center gap-0.5 pt-1">
      <Toggle v-model:pressed="isPicking" variant="ghost" size="xs" square muted tooltip="Point at a node in the game">
        <template #icon>
          <PhCrosshair data-slot="icon" weight="bold" />
        </template>
      </Toggle>
      <Tooltip content="Add a picture of the game">
        <Button variant="ghost" size="xs" square muted aria-label="Add a picture of the game" @click="addPicture">
          <template #icon>
            <PhCamera data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
      <Tooltip :content="isCopied ? 'Copied' : 'Copy with the values, for another agent'">
        <Button variant="ghost" size="xs" square muted :aria-label="isCopied ? 'Copied' : 'Copy with the values'" :disabled="!draft.trim()" @click="copy">
          <template #icon>
            <component :is="isCopied ? PhCheck : PhCopy" data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
      <span class="flex-1" />
      <Tooltip v-if="isWorking" content="Stop the agent">
        <Button variant="secondary" size="xs" square aria-label="Stop the agent" @click="link?.request({ type: 'cancel' })">
          <template #icon>
            <PhStop data-slot="icon" weight="fill" />
          </template>
        </Button>
      </Tooltip>
      <Tooltip v-else content="Send" shortcut="Enter">
        <Button variant="primary" size="xs" square aria-label="Send" :disabled="!canSend" @click="send">
          <template #icon>
            <PhArrowUp data-slot="icon" weight="bold" />
          </template>
        </Button>
      </Tooltip>
    </div>
  </div>
</template>
