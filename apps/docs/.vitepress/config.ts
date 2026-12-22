import type { NavGroup } from './nav.ts'
import tailwindcss from '@tailwindcss/vite'
import { defineConfigWithTheme } from 'vitepress'
import { API, GUIDES } from './nav.ts'
import { examplePlugin, watchExamples } from './plugins/examples.ts'
import { notesPlugin } from './plugins/notes.ts'

/** Before the first paint, or a dark page would flash in white. */
const THEME = `(function(){var h=document.documentElement;try{var t=localStorage.getItem("ineka-theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;h.classList.toggle("dark",d);h.dataset.theme=d?"dark":"light"}catch(e){}})()`

export default defineConfigWithTheme<{ guides: NavGroup[], api: NavGroup[] }>({
  // The site is served from https://ineka-dev.github.io/engine/
  base: '/engine/',
  lang: 'en',
  title: 'Ineka',
  description: 'A small 2D game engine for TypeScript, with an editor inside the running game.',
  // The theme has its own switch.
  appearance: false,
  cleanUrls: false,
  head: [
    ['script', {}, THEME],
    ['link', { rel: 'icon', href: '/engine/favicon.svg', type: 'image/svg+xml' }],
  ],
  markdown: {
    theme: { light: 'github-light', dark: 'github-dark' },
    config: md => md.use(examplePlugin).use(notesPlugin),
  },
  // The API reference links to files that are not pages.
  ignoreDeadLinks: [/^\.{0,2}\/.*(?:\/src|index)/, /api\//],
  themeConfig: { guides: GUIDES, api: API },
  vite: {
    // Its types are the ones of the Vite of the workspace, and VitePress has an older one.
    plugins: [tailwindcss() as any, watchExamples()],
    // The examples are only opened in a browser.
    ssr: { noExternal: [/^@ark-ui/, /^@phosphor-icons/, /^@zag-js/] },
    build: { chunkSizeWarningLimit: 2000 },
  },
})
