import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const SITE = 'https://ineka-dev.github.io/engine/'

const EXAMPLES = fileURLToPath(new URL('../../examples/', import.meta.url))

export interface MarkdownOptions {
  /** The address of a page from the one in the source, such as `./physics#push-a-body`. By default, it stays as it is. */
  readonly link?: (href: string) => string
  /** Where the site is. */
  readonly site?: string
  /** The address of the code of an example. By default, on the site. */
  readonly example?: (name: string) => string
}

/**
 * A guide as plain Markdown, for tools that do not run the page: what only VitePress and our components know
 * becomes text, and an `<Example>` becomes its code.
 *
 * `packages/agent/copy-docs.mjs` also imports this file, with Node alone: no import from VitePress here.
 */
export function toMarkdown(source: string, { link = href => href, site = SITE, example: getUrl = name => `${site}examples/${name}.md` }: MarkdownOptions = {}): string {
  const result: string[] = []
  let fence = ''
  let isGroup = false
  let isNote = false
  const push = (line: string): void => {
    result.push(isNote ? `> ${line}`.trimEnd() : line)
  }

  for (const line of removeFrontmatter(source).split('\n')) {
    const marker = /^\s*(`{3,})/.exec(line)?.[1]
    if (fence) {
      push(line)
      if (marker === fence)
        fence = ''
      continue
    }
    if (marker) {
      fence = marker
      // "ts{4-9} [Name]": what the site highlights, and the name of a tab.
      const label = /\[(.*)\]/.exec(line)?.[1]
      if (isGroup && label)
        push(`${label}:\n`)
      push(/^\s*`{3,}[\w-]*/.exec(line)![0])
      continue
    }

    if (line.startsWith(':::')) {
      const [kind, ...words] = line.slice(3).trim().split(' ')
      const title = words.join(' ')
      isGroup = kind === 'code-group'
      const isDeep = kind === 'details'
      if (isDeep) {
        result.push(`**In depth: ${title}**`)
      }
      else if (kind && !isGroup) {
        const name = kind[0].toUpperCase() + kind.slice(1)
        result.push(`> **${name}${title ? `: ${title}` : ''}**`, '>')
      }
      isNote = !!kind && !isGroup && !isDeep
      continue
    }

    const example = /^<Example\s([^>]*)\/>\s*$/.exec(line)
    if (example) {
      push(getExample(example[1], getUrl))
      continue
    }
    // The boxes of the home page.
    if (/^(?:<\/?div[^>]*>)+$/.test(line))
      continue
    push(line
      .replace(/ \{#[\w-]+\}$/, '')
      .replace(/\]\((\.{1,2}\/[^)\s]*)\)/g, (_, href: string) => `](${link(href)})`))
  }
  return `${result.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`
}

/** The game runs in the page. Here is its code, or a link to it when the guide does not show it. */
function getExample(attributes: string, getUrl: (name: string) => string): string {
  const { name, region, code, keys, try: hint } = getAttributes(attributes)
  const file = `[${name}.ts](${getUrl(name)})`
  const about = `${keys ? `: ${keys.replace(/\.$/, '')}.` : '.'}${hint ? ` Try: ${hint.replace(/\.$/, '')}.` : ''}`
  if (code === 'false')
    return `A game runs here${about} Its code is in ${file}.`
  return `${region ? 'From' : 'Example'} ${file}${about}\n\n\`\`\`ts\n${readExample(readExampleFile(name), region)}\`\`\``
}

export function getAttributes(text: string): Record<string, string> {
  return Object.fromEntries(Array.from(text.matchAll(/([\w-]+)="([^"]*)"/g), ([, key, value]) => [key, value]))
}

export function getExamplePath(name: string): string {
  const file = `${EXAMPLES}${name}.ts`
  if (!existsSync(file))
    throw new Error(`There is no example "${name}" in apps/docs/examples`)
  return file
}

export function readExampleFile(name: string): string {
  return readFileSync(getExamplePath(name), 'utf8')
}

/** An example on its own page. */
export function getExamplePage(name: string, installation: string): string {
  return `# Example: ${name}

A whole \`src/game.ts\`. To run it, use the \`src/main.ts\` of ${installation}

\`\`\`ts
${readExample(readExampleFile(name))}\`\`\`
`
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

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/

export function removeFrontmatter(source: string): string {
  return source.replace(FRONTMATTER, '')
}

/** The `description` of a guide: the site puts it in the page, and `llms.txt` next to the link. */
export function getDescription(source: string): string {
  return /^description: "?(.+?)"?$/m.exec(FRONTMATTER.exec(source)?.[1] ?? '')?.[1] ?? ''
}
