import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const PACKAGES = ['actions', 'agent', 'assets', 'camera', 'collision', 'engine', 'gamepad', 'howler', 'keyboard', 'physics', 'pixi', 'pointer', 'scene', 'test', 'three', 'tween']

export default defineConfig({
  resolve: {
    // The sources, so that tests do not need a build.
    alias: Object.fromEntries(PACKAGES.map(name =>
      [`@ineka/${name}`, fileURLToPath(new URL(`packages/${name}/src/index.ts`, import.meta.url))])),
  },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/docs/examples/**/*.test.ts', 'apps/docs/.vitepress/llms/**/*.test.ts'],
  },
})
