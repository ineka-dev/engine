import type { AgentLink, ChatImage, ChatState } from '@ineka/agent/protocol'
import type { Engine, NodeId } from '@ineka/engine'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type { ReferenceSource } from './references'
import { computed, ref, shallowRef } from 'vue'
import { getReference } from './references'

/** The conversation with a coding agent, when the game is served by the Vite plugin of `@ineka/agent`. */
export interface Chat {
  /** What talks to the agent. Without it, nothing of the chat is shown. */
  link: Readonly<ShallowRef<AgentLink | null>>
  state: Readonly<ShallowRef<ChatState | null>>
  /** Whether the agent has asked something and cannot go on. */
  isWaiting: ComputedRef<boolean>
  /** What to write where the cursor is, until the message takes it. */
  insertion: Ref<string>
  /** The pictures that go with the next message. */
  images: ShallowRef<readonly ChatImage[]>
  /** Whether the next click in the game chooses a node for the message. */
  isPicking: Ref<boolean>
  /** Whether the window was already open when the page was loaded: the keyboard then stays with the game. */
  isRestored: boolean
  /** Opens the chat with something to talk about. */
  ask: (text: string) => void
  /** Opens the chat with nodes, or with a value of them such as `.Transform.x`. */
  askAbout: (ids: readonly NodeId[], path?: string) => void
  /** What the references of a message are read from. */
  getSource: () => ReferenceSource
  /** Looks for the link: the plugins of a game can start before it is there. */
  connect: () => void
  dispose: () => void
}

export function createChat(engine: Engine, getSource: () => ReferenceSource, reveal: () => void, isRestored: boolean): Chat {
  const link = shallowRef<AgentLink | null>(null)
  const state = shallowRef<ChatState | null>(null)
  const insertion = ref('')
  const isPicking = ref(false)
  let stop: (() => void) | undefined

  const ask = (text: string): void => {
    insertion.value += `${text} `
    reveal()
  }

  return {
    link,
    state,
    isWaiting: computed(() => state.value?.status === 'working' && state.value.entries.some(entry => entry.kind === 'permission' && entry.answer === undefined)),
    insertion,
    images: shallowRef([]),
    isPicking,
    isRestored,
    ask,
    askAbout: (ids, path) => ask(getReference(engine, ids, path)),
    getSource,
    connect() {
      const found = engine.context.agent as AgentLink | undefined
      if (link.value || !found)
        return
      link.value = found
      state.value = found.state
      stop = found.onChange(() => state.value = found.state)
    },
    dispose: () => stop?.(),
  }
}
