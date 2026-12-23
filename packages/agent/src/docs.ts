import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** How much of the documentation one answer holds, in characters. */
const MAX_LENGTH = 9000
const MAX_SECTIONS = 5

export interface Section {
  readonly page: string
  readonly title: string
  readonly text: string
}

/** The guides that come with this version of the package. */
export function getDocsFolder(): string {
  return fileURLToPath(new URL('../docs/', import.meta.url))
}

export function readDocs(folder: string = getDocsFolder()): Map<string, string> {
  return new Map(readdirSync(folder).filter(name => name.endsWith('.md')).sort().map(name => [name.slice(0, -3), readFileSync(join(folder, name), 'utf8')]))
}

/** Answers the `ineka_docs` tool. */
export function askDocs(docs: ReadonlyMap<string, string>, { query, page }: { query?: string, page?: string }): string {
  if (page) {
    const text = docs.get(page.replace(/\.md$/, ''))
    if (!text)
      throw new Error(`There is no guide ${page}. There are ${[...docs.keys()].join(', ')}`)
    return text
  }
  if (!query)
    return `The guides, to read with \`page\`:\n${Array.from(docs, ([name, text]) => `- ${name}: ${getTitle(text)}`).join('\n')}`

  const sections = searchDocs(docs, query)
  if (sections.length === 0)
    return `Nothing about "${query}". The guides are ${[...docs.keys()].join(', ')}`
  let result = ''
  for (const { page: name, title, text } of sections) {
    const part = `<!-- ${name} -->\n${text.trim()}\n\n`
    if (result && result.length + part.length > MAX_LENGTH) {
      result += `Also: "${title}" in ${name}\n`
      continue
    }
    result += part.length > MAX_LENGTH ? `${part.slice(0, MAX_LENGTH)}…\n\n` : part
  }
  return result.trim()
}

export function searchDocs(docs: ReadonlyMap<string, string>, query: string): Section[] {
  const words = [...new Set(getWords(query))]
  // The guides explain the examples, and link to them.
  const sections = [...docs].filter(([page]) => !page.startsWith('example-')).flatMap(([page, text]) => splitSections(page, text))
  // A word that is everywhere says little.
  const weights = words.map((word) => {
    const count = sections.filter(({ text }) => countWord(text, word) > 0).length
    return count === 0 ? 0 : Math.log(1 + sections.length / count)
  })
  return sections
    .map((section) => {
      const score = words.reduce((sum, word, i) => {
        const inTitle = countWord(section.title, word) > 0 || section.page.startsWith(word) ? 3 : 0
        // A section about something says its name more than once.
        return sum + weights[i] * (inTitle + Math.log2(1 + countWord(section.text, word)))
      }, 0)
      return { section, score }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SECTIONS)
    .map(({ section }) => section)
}

/** Cuts a page at its headings, and not in its code. */
export function splitSections(page: string, text: string): Section[] {
  const sections: { page: string, title: string, lines: string[] }[] = []
  let isCode = false
  for (const line of text.split('\n')) {
    if (line.startsWith('```'))
      isCode = !isCode
    const title = isCode ? undefined : /^#{1,3} (.+)/.exec(line)?.[1]
    if (title || sections.length === 0)
      sections.push({ page, title: title ?? page, lines: [] })
    sections.at(-1)!.lines.push(line)
  }
  return sections.map(({ lines, ...section }) => ({ ...section, text: lines.join('\n') }))
    .filter(({ text: content }) => content.trim().includes('\n'))
}

function getTitle(text: string): string {
  return /^# (.+)/m.exec(text)?.[1] ?? ''
}

/** Also the parts of names: "moveAndSlide" is found with "slide". Without the last "s". */
function getWords(text: string): string[] {
  return text.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z\d]+/).filter(word => word.length > 1).map(word => word.replace(/s$/, ''))
}

function countWord(text: string, word: string): number {
  // "slide" is also in "sliding", but "star" is not what "start" is about.
  return getWords(text).reduce((sum, other) => sum + (other === word ? 1 : word.length > 3 && other.startsWith(word) ? 0.3 : 0), 0)
}
