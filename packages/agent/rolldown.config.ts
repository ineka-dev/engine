import { env } from 'node:process'
import { defineConfig } from 'rolldown'
import { dts } from 'rolldown-plugin-dts'

const minify = env.NODE_ENV === 'production'

export default defineConfig([
  // Runs in Node, next to Vite or on its own.
  {
    input: { index: 'src/index.ts', cli: 'src/cli.ts' },
    platform: 'node',
    external: [/^node:/, 'vite'],
    output: { dir: 'dist', format: 'es', chunkFileNames: '[name].js', sourcemap: true },
  },
  // Runs in the page, with the engine of the game.
  {
    input: { page: 'src/page/index.ts' },
    platform: 'browser',
    external: ['@ineka/engine', /^node:/],
    output: { dir: 'dist', format: 'es', minify },
  },
  {
    input: { index: 'src/index.ts', protocol: 'src/protocol.ts' },
    external: [/^node:/, 'vite', '@ineka/engine'],
    plugins: [dts({ emitDtsOnly: true })],
    output: { dir: 'dist', format: 'es' },
  },
])
