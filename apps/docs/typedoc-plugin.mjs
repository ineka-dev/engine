// @ts-check
import { readFileSync } from 'node:fs'
import { MarkdownPageEvent } from 'typedoc-plugin-markdown'

/**
 * Makes two things clearer in the API reference:
 *
 * - The type of a trait says little. Its page shows the fields as they are in the code, with their defaults and comments.
 * - TypeDoc calls a parameter `__namedParameters` when the code destructures it.
 *
 * @param {import('typedoc-plugin-markdown').MarkdownApplication} app
 */
export function load(app) {
  app.renderer.on(MarkdownPageEvent.END, (page) => {
    if (!page.contents)
      return
    page.contents = page.contents.replaceAll('...`__namedParameters`', '...`data`').replaceAll('__namedParameters', 'options')
    const source = /** @type {any} */ (page.model)?.sources?.[0]
    if (source && /^> `const` \*\*\w+\*\*: \[?`TraitDefinition`/m.test(page.contents))
      page.contents = page.contents.replace(/^> `const` .*$/m, () => `\`\`\`ts\n${readTrait(source.fullFileName, source.line)}\n\`\`\``)
  })
}

/**
 * The first argument of `defineTrait`: the options after it are for tools.
 *
 * @param {string} file
 * @param {number} line
 */
function readTrait(file, line) {
  const lines = readFileSync(file, 'utf8').split('\n').slice(line - 1)
  if (!lines[0].endsWith('{'))
    return lines[0].replace(/^export |, \{.*$/g, '').replace(/\)?$/, ')')
  const end = lines.findIndex(text => text.startsWith('}'))
  return `${lines.slice(0, end).join('\n').replace(/^export /, '')}\n})`
}
