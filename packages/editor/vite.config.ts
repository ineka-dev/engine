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
  plugins: [teleportToEditor(), vue(), tailwindcss()],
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
