/** A coding agent that is installed on the machine of the developer. */
export interface AgentInfo {
  readonly id: string
  /** Its own name, such as "Gemini CLI". */
  readonly label: string
}

/** Something of the game that a message is about, with what it was when the message was sent. */
export interface ChatReference {
  /** As it is written in the message, with the `@`: `@Player`, `@Player.Transform.x`, `@logs`. */
  readonly label: string
  /** What it is, in a word: "node", "value", "trait", "system", "command", "logs", "screen". */
  readonly kind: string
  /** What the agent reads: JSON, or plain text. */
  readonly content: string
}

/** A picture, without the `data:` prefix. */
export interface ChatImage {
  readonly mimeType: string
  readonly data: string
}

export interface ChatMessage {
  readonly text: string
  readonly references: readonly ChatReference[]
  readonly images?: readonly ChatImage[]
}

export interface PermissionOption {
  readonly id: string
  readonly label: string
  readonly isAllowed: boolean
}

/** One item of the conversation. An item that changes, such as a text being written, keeps its `id`. */
export type ChatEntry
  = | { readonly id: string, readonly kind: 'user', readonly text: string, readonly references: readonly ChatReference[], readonly imageCount: number }
    /** Markdown. */
    | { readonly id: string, readonly kind: 'agent', readonly text: string }
    | {
      readonly id: string
      readonly kind: 'tool'
      /** What it does: "Edit src/ball.ts", "game_advance". */
      readonly title: string
      readonly status: 'running' | 'done' | 'failed'
      /** What it was given, and then what went wrong. */
      readonly detail?: string
    }
    /** The agent asks before doing something. It waits until it is answered. */
    | {
      readonly id: string
      readonly kind: 'permission'
      readonly title: string
      readonly detail?: string
      readonly options: readonly PermissionOption[]
      /** The ID of the chosen option, or `cancelled`. */
      readonly answer?: string
    }
    | { readonly id: string, readonly kind: 'notice', readonly level: 'info' | 'error', readonly text: string }

/** The conversation. The server keeps it: it survives when the page loads again, which happens each time the agent changes the game. */
export interface ChatState {
  /** Why the chat cannot be used, or null. */
  readonly unavailable: string | null
  readonly agents: readonly AgentInfo[]
  /** The ID of the chosen agent. It cannot change during a conversation. */
  readonly agent: string | null
  readonly status: 'idle' | 'working'
  readonly entries: readonly ChatEntry[]
}

/** What the page sends to the server for the chat. */
export type ChatRequest
  = | { readonly type: 'send', readonly message: ChatMessage }
    /** Stops what the agent is doing. The conversation can go on. */
    | { readonly type: 'cancel' }
    /** Starts a new conversation, with another agent if there is one. */
    | { readonly type: 'reset', readonly agent?: string }
    | { readonly type: 'answer', readonly entry: string, readonly option: string }

/** What changes in the conversation. */
export type ChatChange
  = | { readonly type: 'state', readonly state: ChatState }
    | { readonly type: 'entry', readonly entry: ChatEntry }
    | { readonly type: 'status', readonly status: ChatState['status'] }

/** What the editor uses, as `engine.context.agent`. It is only there with the Vite plugin of this package. */
export interface AgentLink {
  /** Null until the server has answered. A new object after each change. */
  readonly state: ChatState | null
  /** Calls a function after each change of `state`. Returns a function that stops it. */
  readonly onChange: (listener: () => void) => () => void
  readonly request: (request: ChatRequest) => void
}

/** What a tool gives back to an agent. */
export interface ToolResult {
  readonly text: string
  readonly image?: ChatImage
  readonly isError?: boolean
}

/** What the page tells the server about itself. */
export interface PageInfo {
  readonly title: string
  readonly url: string
  readonly isVisible: boolean
  /** Whether a game has started in it. */
  readonly hasGame: boolean
  /** `performance.timeOrigin`, which tells two pages with the same address apart. */
  readonly openedAt: number
}

/** The events of the websocket of Vite, which carries everything between the page and the server. */
export const EVENTS = {
  /** Page to server: `{ token, info: PageInfo }`, at the start and when it changes. */
  hello: 'ineka:hello',
  /** Server to page: `{ id, name, args }`. */
  call: 'ineka:call',
  /** Page to server: `{ token, id, result: ToolResult }`. */
  result: 'ineka:result',
  /** Page to server: `{ token, request: ChatRequest }`. */
  chat: 'ineka:chat',
  /** Server to page: a `ChatChange`. */
  chatChange: 'ineka:chat-change',
  /** Server to page: what the project has not set up, as sentences. Not sent when the hints are turned off. */
  hints: 'ineka:hints',
} as const
