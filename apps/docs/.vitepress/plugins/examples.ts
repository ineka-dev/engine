import type { MarkdownRenderer, UserConfig } from 'vitepress'
import { fileURLToPath } from 'node:url'
import { getAttributes, getExamplePath, readExample, readExampleFile } from '../llms/markdown.ts'

const FOLDER = fileURLToPath(new URL('../../examples/', import.meta.url))
type VitePlugin = Extract<NonNullable<NonNullable<UserConfig['vite']>['plugins']>[number], { name: string }>

const TAG = /^<Example\s([^>]*)\/>\s*$/

/**
 * `<Example name="move" />` in a guide shows a file of the `examples` folder: the game that runs, and its code.
 *
 * - `lines="4-9"` highlights some lines.
 * - `region="paddle"` only shows what is between `// #region paddle` and `// #endregion paddle`.
 * - `code="false"` only shows the game, and `game="false"` only the code.
 *
 * The Markdown for AI tools gets the code in place of the tag: see `llms/markdown.ts`.
 */
export function examplePlugin(md: MarkdownRenderer): void {
  md.block.ruler.before('html_block', 'example', (state, startLine, _endLine, silent) => {
    const line = state.src.slice(state.bMarks[startLine] + state.tShift[startLine], state.eMarks[startLine])
    const match = TAG.exec(line)
    if (!match)
      return false
    if (silent)
      return true

    const { name, lines, region, code, game } = getAttributes(match[1])
    // The page is built again when the file changes.
    state.env.includes?.push(getExamplePath(name))

    if (game !== 'false')
      state.push('html_block', '', 0).content = `<Example ${match[1]}>\n`
    if (code !== 'false') {
      const fence = state.push('fence', 'code', 0)
      fence.info = `ts${lines ? `{${lines}}` : ''}`
      fence.content = readExample(readExampleFile(name), region)
      fence.map = [startLine, startLine + 1]
    }
    if (game !== 'false')
      state.push('html_block', '', 0).content = '</Example>\n'
    state.line = startLine + 1
    return true
  })
}

/** The page that runs the examples has a list of them: it is made again when you add one. */
export function watchExamples(): VitePlugin {
  const page = fileURLToPath(new URL('../theme/PlayPage.vue', import.meta.url))
  return {
    name: 'ineka:watch-examples',
    configureServer({ moduleGraph, watcher, ws }) {
      const refresh = (file: string): void => {
        if (!file.replaceAll('\\', '/').startsWith(FOLDER))
          return
        for (const module of moduleGraph.getModulesByFile(page) ?? [])
          moduleGraph.invalidateModule(module)
        ws.send({ type: 'full-reload' })
      }
      watcher.on('add', refresh).on('unlink', refresh)
    },
  }
}
