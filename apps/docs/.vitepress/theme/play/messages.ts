/** What a page and the frame of a game tell each other. */
export type ToGame
  = | { type: 'ineka:run', code: string }
    | { type: 'ineka:open-editor' }
    | { type: 'ineka:parts', parts: string[] }

export type FromGame
  = | { type: 'ineka:ready' }
    | { type: 'ineka:running' }
    | { type: 'ineka:error', message: string }
