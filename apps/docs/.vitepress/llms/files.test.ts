import { describe, expect, it } from 'vitest'
import { cleanApi, getFile, getPaths } from './files'
import { SITE, toMarkdown } from './markdown'

const paths = getPaths()
const files = new Map(paths.map(path => [path, getFile(path)!]))
/** Without the code, where `[x](y)` is not a link. */
function withoutCode(text: string): string {
  let isCode = false
  return text.split('\n').filter((line) => {
    const isFence = /^(?:> )? *```/.test(line)
    if (isFence)
      isCode = !isCode
    return !isFence && !isCode
  }).join('\n').replace(/`[^`\n]*`/g, '')
}

describe('the files for AI tools', () => {
  it('follows the format of llms.txt', () => {
    const text = withoutCode(files.get('llms.txt')!)
    expect(text).toMatch(/^# Ineka\n\n> \S/)
    expect(text.match(/^# /gm)).toHaveLength(1)
    const [, ...sections] = text.split(/^## /m)
    expect(sections.length).toBeGreaterThan(5)
    for (const section of sections) {
      const lines = section.split('\n').slice(1).filter(line => line.startsWith('-'))
      expect(lines.length).toBeGreaterThan(0)
      for (const line of lines)
        expect(line).toMatch(/^- \[[^\]]+\]\(https:\/\/[^)]+\): \S/)
    }
  })

  it('only links to files that exist', () => {
    // The API is generated: `pnpm docs:generate`.
    const missing = [...files].flatMap(([path, text]) => Array.from(withoutCode(text).matchAll(/\]\(([^)\s]+)\)/g), ([, href]) => href)
      .filter(href => href.startsWith(SITE) ? !files.has(href.slice(SITE.length).split('#')[0]) && !href.includes('/api/') : !href.startsWith('http') && !href.startsWith('#'))
      .map(href => `${path}: ${href}`))
    expect(missing).toEqual([])
  })

  it('leaves nothing that only the site understands', () => {
    for (const [path, text] of files)
      expect(withoutCode(text), path).not.toMatch(/^:::|<Example|<\/?div|\{#|^---\ndescription/m)
  })
})

describe('the Markdown of a guide', () => {
  it('turns notes and tabs into text', () => {
    expect(toMarkdown('---\ndescription: x\n---\n\n# A\n\n::: tip Be quick\nRun.\n\n```ts\na()\n```\n:::\n\n::: code-group\n```bash [npm]\nnpm i\n```\n:::\n'))
      .toBe('# A\n\n> **Tip: Be quick**\n>\n> Run.\n>\n> ```ts\n> a()\n> ```\n\nnpm:\n\n```bash\nnpm i\n```\n')
  })

  it('shows the code of an example, or where it is', () => {
    expect(toMarkdown('<Example name="hello" keys="Look" />')).toMatch(/^Example \[hello\.ts\]\(.*examples\/hello\.md\): Look\.\n\n```ts\nimport[\s\S]*\n```\n$/)
    expect(toMarkdown('<Example name="hello" code="false" />')).not.toContain('```')
  })

  it('leaves the code alone', () => {
    const code = '```md\n::: tip\n[a](./b)\n<Example name="no" />\n```\n'
    expect(toMarkdown(code, { link: () => 'changed' })).toBe(code)
  })
})

it('makes the signatures of the API plain code', () => {
  expect(cleanApi('[ineka-monorepo](../index.md) / a\n\n# Function: a()\n\n> **a**\\<`T`\\>(`b`): [`C`](../C.md)\\<`T`\\>\n\nDefined in: [a.ts:1](https://x.y)\n\nDoes it.\n'))
    .toBe('# Function: a()\n\n```ts\na<T>(b): C<T>\n```\n\nDoes it.\n')
})
