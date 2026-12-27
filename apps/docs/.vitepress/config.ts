import type { NavGroup } from './nav.ts'
import tailwindcss from '@tailwindcss/vite'
import { createCssVariablesTheme } from 'shiki'
import { defineConfigWithTheme } from 'vitepress'
import { SITE } from './llms/markdown.ts'
import { API, GUIDES } from './nav.ts'
import { examplePlugin, watchExamples } from './plugins/examples.ts'
import { getMarkdownLink, serveLlms, writeLlms } from './plugins/llms.ts'
import { notesPlugin } from './plugins/notes.ts'

/** Before the first paint, or a dark page would flash in white. */
const THEME = `(function(){var h=document.documentElement;try{var t=localStorage.getItem("ineka-theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;h.classList.toggle("dark",d);h.dataset.theme=d?"dark":"light"}catch(e){}})()`

const BASE = new URL(SITE).pathname

// The colors are in theme/style.css. As in fndn/ui, names and operators stay quiet.
const codeTheme = createCssVariablesTheme({ name: 'fndn', variablePrefix: '--code-', fontStyle: false })
codeTheme.tokenColors!.push({
  scope: ['variable.other.constant', 'variable.other.object', 'variable.other.property', 'variable.language', 'keyword.operator', 'punctuation.separator.key-value', 'support.type.primitive', 'entity.name.type', 'string.unquoted.argument.shell', 'string.unquoted.argument.shell constant'],
  settings: { foreground: 'var(--code-foreground)' },
}, {
  scope: ['keyword.operator.new', 'keyword.operator.expression', 'storage.type.function.arrow'],
  settings: { foreground: 'var(--code-token-keyword)' },
})

export default defineConfigWithTheme<{ guides: NavGroup[], api: NavGroup[] }>({
  base: BASE,
  lang: 'en',
  title: 'Ineka',
  description: 'A small 2D game engine for TypeScript, with an editor inside the running game.',
  // The theme has its own switch.
  appearance: false,
  cleanUrls: false,
  head: [
    ['script', {}, THEME],
    ['link', { rel: 'icon', href: `${BASE}favicon.svg`, type: 'image/svg+xml' }],
    ['link', { rel: 'describedby', type: 'text/plain', href: `${BASE}llms.txt` }],
  ],
  sitemap: { hostname: SITE, transformItems: items => items.filter(({ url }) => url !== 'play.html') },
  transformPageData(page) {
    page.frontmatter.head = [...page.frontmatter.head ?? [], ...getMarkdownLink(BASE, page)]
  },
  buildEnd: ({ outDir }) => writeLlms(outDir),
  markdown: {
    theme: codeTheme,
    config: md => md.use(examplePlugin).use(notesPlugin),
  },
  // The API reference links to files that are not pages.
  ignoreDeadLinks: [/^\.{0,2}\/.*(?:\/src|index)/, /api\//],
  themeConfig: { guides: GUIDES, api: API },
  vite: {
    // Its types are the ones of the Vite of the workspace, and VitePress has an older one.
    plugins: [tailwindcss() as any, watchExamples(), serveLlms(BASE)],
    // The examples are only opened in a browser.
    ssr: { noExternal: [/^@ark-ui/, /^@phosphor-icons/, /^@zag-js/] },
    // Found at the start, or the first visit of a page that uses them would load it twice.
    optimizeDeps: {
      include: ['@codemirror/autocomplete', '@codemirror/commands', '@codemirror/lang-javascript', '@codemirror/language', '@codemirror/state', '@codemirror/view', '@lezer/highlight', 'codemirror', 'howler', 'pixi.js', 'sucrase'],
    },
    build: { chunkSizeWarningLimit: 2000 },
  },
})
