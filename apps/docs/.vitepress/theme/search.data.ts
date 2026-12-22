import type { SearchEntry } from './search'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GUIDES } from '../nav.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

declare const data: SearchEntry[]
export { data }

export default {
  watch: ['../../guide/*.md'],
  load(): SearchEntry[] {
    return [...readGuides(), ...readApi()]
  },
}

/** One entry for each title, with the text under it. */
function readGuides(): SearchEntry[] {
  return GUIDES.flatMap(({ items }) => items).flatMap(({ text: page, link }) => {
    const path = `${link}${link.endsWith('/') ? 'index' : ''}`
    if (!existsSync(`${ROOT}${path}.md`))
      return []
    const source = readFileSync(`${ROOT}${path}.md`, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '')
    const url = link.endsWith('/') ? link : `${link}.html`
    const entries: SearchEntry[] = [{ link: url, title: page, page, text: '' }]
    let isCode = false
    for (const line of source.split('\n')) {
      if (line.startsWith('```'))
        isCode = !isCode
      const title = isCode ? null : /^(#{2,3}) (.+)$/.exec(line)
      if (title) {
        const [, id] = /\{#([\w-]+)\}/.exec(title[2]) ?? []
        const name = title[2].replace(/\s*\{#.*\}/, '').replaceAll('`', '')
        entries.push({ link: `${url}#${id ?? slugify(name)}`, title: name, page, text: '' })
      }
      else {
        entries.at(-1)!.text += `${line.replace(/[`*|[\]]/g, '').replace(/\s+/g, ' ')} `
      }
    }
    return entries
  })
}

/** Everything that the packages export, by name. */
function readApi(): SearchEntry[] {
  const entries: SearchEntry[] = []
  let files: string[] = []
  try {
    files = readdirSync(`${ROOT}api`, { recursive: true, encoding: 'utf8' })
  }
  catch { /* It is generated: `pnpm docs:generate`. */ }
  for (const file of files.sort()) {
    const match = /^([\w-]+)\/src\/(?:functions|variables|classes|interfaces|type-aliases)\/(\w+)\.md$/.exec(file.replaceAll('\\', '/'))
    if (match)
      entries.push({ link: `/api/${match[0].replace(/\.md$/, '.html')}`, title: match[2], page: `@ineka/${match[1]}`, text: '' })
  }
  return entries
}

/** As VitePress does for the links to titles. */
function slugify(text: string): string {
  return text.normalize('NFKD').replace(/[\u0300-\u036F]/g, '').replace(/[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').replace(/^(\d)/, '_$1').toLowerCase()
}
