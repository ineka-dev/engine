<script setup lang="ts">
import type { Completion, Suggestion } from '../lib/complete'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { complete, getCallHint } from '../lib/complete'
import { useSession } from '../session'
import { InputGroup } from './ui/input-group'

/** Where the code of the console is typed. Tab completes a word, Enter runs the line. */
const emit = defineEmits<{ run: [code: string] }>()

const session = useSession()
const { settings, draft, getScope } = session

const code = ref('')
const completion = ref<Completion | null>(null)
const hint = ref<string | null>(null)
const highlighted = ref(0)
/** Enter only takes a suggestion that was reached with the arrow keys. */
let isPicked = false

const isListOpen = computed(() => completion.value !== null && completion.value.suggestions.length > 0)
let historyIndex = settings.history.length

const element = ref<HTMLElement>()
const list = ref<HTMLElement>()
const getInput = (): HTMLInputElement => element.value!.querySelector('input')!

function close(): void {
  completion.value = null
  isPicked = false
}

function update(): void {
  const cursor = getInput().selectionStart ?? code.value.length
  const scope = getScope()
  completion.value = complete(code.value, cursor, scope)
  hint.value = getCallHint(code.value, cursor, scope)
  highlighted.value = 0
  isPicked = false
}

/** Writes code in the field, with the cursor in the right place. */
async function write(text: string, cursor: number = text.length): Promise<void> {
  code.value = text
  await nextTick()
  getInput().focus()
  getInput().setSelectionRange(cursor, cursor)
}

async function accept({ insert }: Suggestion): Promise<void> {
  const { from } = completion.value!
  const end = getInput().selectionStart ?? code.value.length
  await write(code.value.slice(0, from) + insert + code.value.slice(end), from + insert.length)
  update()
  close()
}

async function move(step: number): Promise<void> {
  const { length } = completion.value!.suggestions
  highlighted.value = (highlighted.value + step + length) % length
  isPicked = true
  await nextTick()
  list.value?.children[highlighted.value]?.scrollIntoView({ block: 'nearest' })
}

function recall(step: number): void {
  const index = historyIndex + step
  if (index < 0 || index > settings.history.length)
    return
  historyIndex = index
  hint.value = null
  void write(settings.history[index] ?? '')
}

function run(): void {
  if (!code.value.trim())
    return
  emit('run', code.value)
  code.value = ''
  hint.value = null
  close()
  historyIndex = settings.history.length
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
    return
  const suggestion = isListOpen.value ? completion.value!.suggestions[highlighted.value] : undefined
  switch (event.key) {
    case 'Enter':
      if (suggestion && isPicked)
        void accept(suggestion)
      else
        run()
      break
    case 'Tab':
      // Without a suggestion, it goes to the next control as anywhere else.
      if (!suggestion || event.shiftKey)
        return
      void accept(suggestion)
      break
    case 'Escape':
      if (!suggestion)
        return
      close()
      break
    case 'ArrowUp':
      if (suggestion)
        void move(-1)
      else
        recall(-1)
      break
    case 'ArrowDown':
      if (suggestion)
        void move(1)
      else
        recall(1)
      break
    default:
      return
  }
  event.preventDefault()
}

function takeDraft(): void {
  if (!draft.value)
    return
  const text = draft.value
  draft.value = ''
  void write(text).then(update)
}
watch(draft, takeDraft)

onMounted(() => {
  // Opened to type in it, most of the time.
  if (!session.isConsoleRestored)
    getInput().focus()
  session.isConsoleRestored = false
  takeDraft()
})
</script>

<template>
  <div ref="element" class="relative" @focusout="close">
    <ul
      v-if="isListOpen"
      id="editor-suggestions"
      ref="list"
      role="listbox"
      aria-label="Suggestions"
      class="absolute inset-x-0 bottom-full z-1 mb-1 max-h-40 overflow-y-auto overscroll-contain rounded-card bg-surface p-1 font-mono text-xs shadow-raised"
    >
      <li
        v-for="(suggestion, index) in completion!.suggestions"
        :id="`editor-suggestion-${index}`"
        :key="suggestion.label"
        role="option"
        :aria-selected="index === highlighted"
        class="flex cursor-pointer items-baseline gap-3 rounded-chip px-2 py-0.75"
        :class="index === highlighted && 'bg-hover-2'"
        @pointermove="highlighted = index"
        @pointerdown.prevent
        @click="accept(suggestion)"
      >
        <span class="max-w-[70%] shrink-0 truncate" :title="suggestion.label">{{ suggestion.label }}</span>
        <span class="min-w-0 flex-1 truncate text-end text-ink-2" :title="suggestion.detail">{{ suggestion.detail }}</span>
      </li>
    </ul>
    <p v-else-if="hint" id="editor-hint" class="absolute inset-x-0 bottom-full z-1 mb-1 truncate rounded-card bg-surface px-3 py-1.5 font-mono text-xs text-ink-2 shadow-raised" :title="hint">
      {{ hint }}
    </p>

    <InputGroup
      v-model:value="code"
      mono
      size="sm"
      variant="subtle"
      placeholder="A command, or JavaScript"
      aria-label="Command"
      role="combobox"
      aria-autocomplete="list"
      aria-haspopup="listbox"
      :aria-expanded="isListOpen"
      :aria-controls="isListOpen ? 'editor-suggestions' : undefined"
      :aria-activedescendant="isListOpen ? `editor-suggestion-${highlighted}` : undefined"
      :aria-describedby="!isListOpen && hint ? 'editor-hint' : undefined"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      @input="nextTick(update)"
      @keydown="onKeyDown"
    >
      <template #start>
        <span class="font-mono text-ink-2">›</span>
      </template>
    </InputGroup>
  </div>
</template>
