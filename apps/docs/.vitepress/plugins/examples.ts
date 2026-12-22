import type { MarkdownRenderer, UserConfig } from 'vitepress'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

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
 * The guides of `@ineka/agent` get the code in place of the tag: see packages/agent/copy-docs.mjs.
 */
export function examplePlugin(md: MarkdownRenderer): void {
  md.block.ruler.before('html_block', 'example', (state, startLine, _endLine, silent) => {
    const line = state.src.slice(state.bMarks[startLine] + state.tShift[startLine], state.eMarks[startLine])
    const match = TAG.exec(line)
    if (!match)
      return false
    if (silent)
      return true

    const attributes = Object.fromEntries(Array.from(match[1].matchAll(/([\w-]+)="([^"]*)"/g), ([, key, value]) => [key, value]))
    const { name, lines, region, code, game } = attributes
    const file = `${FOLDER}${name}.ts`
    if (!existsSync(file))
      throw new Error(`There is no example "${name}" in apps/docs/examples`)
    // The page is built again when the file changes.
    state.env.includes?.push(file)

    if (game !== 'false')
      state.push('html_block', '', 0).content = `<Example ${match[1]}>\n`
    if (code !== 'false') {
      const fence = state.push('fence', 'code', 0)
      fence.info = `ts${lines ? `{${lines}}` : ''}`
      fence.content = readExample(readFileSync(file, 'utf8'), region)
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

/** Without the markers of the regions. */
export function readExample(source: string, region?: string): string {
  let lines = source.trimEnd().split('\n')
  if (region) {
    const start = lines.findIndex(line => line.trim() === `// #region ${region}`)
    const end = lines.findIndex(line => line.trim() === `// #endregion ${region}`)
    if (start < 0 || end < 0)
      throw new Error(`There is no region "${region}"`)
    lines = lines.slice(start + 1, end)
    const indent = Math.min(...lines.filter(line => line.trim()).map(line => line.search(/\S/)))
    lines = lines.map(line => line.slice(indent))
  }
  return `${lines.filter(line => !/^\s*\/\/ #(?:end)?region/.test(line)).join('\n')}\n`
}
