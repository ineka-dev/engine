import type { Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

/** Opens the popups of the fndn/ui components in the editor, and not in the page of the game. */
function teleportToEditor(): Plugin {
  return {
    name: 'teleport-to-editor',
    enforce: 'pre',
    transform(code, id) {
      if (id.includes('/components/ui/') && id.endsWith('.vue'))
        return code.replaceAll('to="body"', ':to="$editorPortal"')
    },
  }
}

/** Leaves out what would listen to the page for good: `src/lib/modality.ts` does it for the editor. */
function dropModality(): Plugin {
  return {
    name: 'drop-modality',
    enforce: 'pre',
    load(id) {
      if (id.endsWith('/components/ui/lib/modality.ts'))
        return 'export function trackModality() {}'
    },
  }
}

/** Ends what the components listen to on the page when the editor is removed, and not only when the page closes. */
function stopFocusTracking(): Plugin {
  const end = 'win.addEventListener("beforeunload"'
  return {
    name: 'stop-focus-tracking',
    transform(code, id) {
      if (!id.includes('/@zag-js/focus-visible/dist/'))
        return
      if (!code.includes(end))
        this.error('@zag-js/focus-visible has changed: check that nothing listens to the page once the editor is uninstalled')
      return code.replace(end, 'win.addEventListener("ineka-editor-removed"')
    },
  }
}

/** Makes the page-wide rules of fndn/ui apply to the editor, which lives in a shadow root. */
const scopeToEditor = {
  postcssPlugin: 'scope-to-editor',
  Rule(rule: { selector: string }) {
    const selector = rule.selector
      .replace(/:(?:root|host)(?![\w-])/g, '.ineka-editor')
      .replace(/(^|[\s,(>+~])(?:html|body)(?=$|[\s,.:[)>+~])/g, '$1.ineka-editor')
    if (selector !== rule.selector)
      rule.selector = selector
  },
  Declaration(declaration: { value: string }) {
    // 1rem depends on the page of the game.
    const value = declaration.value.replace(/(-?(?:\d+(?:\.\d+)?|\.\d+))rem\b/g, (_, size) => `${Number(size) * 16}px`)
    if (value !== declaration.value)
      declaration.value = value
  },
}

export default defineConfig({
  plugins: [teleportToEditor(), dropModality(), stopFocusTracking(), vue(), tailwindcss()],
  css: { postcss: { plugins: [scopeToEditor] } },
  // Vue is part of the bundle: it does not depend on the mode of the game's bundler.
  define: {
    'process.env.NODE_ENV': '"production"',
    '__VUE_OPTIONS_API__': 'false',
    '__VUE_PROD_DEVTOOLS__': 'false',
    '__VUE_PROD_HYDRATION_MISMATCH_DETAILS__': 'false',
  },
  build: {
    license: { fileName: 'licenses.md' },
    lib: { entry: { index: 'src/index.ts', stub: 'src/stub.ts' }, formats: ['es'] },
    rollupOptions: { external: ['@ineka/engine'] },
  },
})
