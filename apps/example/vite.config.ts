import { inekaAgent } from '@ineka/agent'
import { defineConfig } from 'vite'

export default defineConfig({
  // Only for the development server: AI agents can play the game, and the editor has a chat.
  plugins: [inekaAgent()],
  server: {
    port: 3000,
    open: true,
  },
})
