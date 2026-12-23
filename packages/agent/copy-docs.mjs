// The guides and the examples go with the package: agents then read the ones of the version that is installed.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getExamplePage, toMarkdown } from '../../apps/docs/.vitepress/llms/markdown.ts'

const from = fileURLToPath(new URL('../../apps/docs/guide/', import.meta.url))
const examples = fileURLToPath(new URL('../../apps/docs/examples/', import.meta.url))
const to = fileURLToPath(new URL('./docs/', import.meta.url))

rmSync(to, { recursive: true, force: true })
mkdirSync(to)
for (const name of readdirSync(from).filter(file => file.endsWith('.md')))
  writeFileSync(to + name, toMarkdown(readFileSync(from + name, 'utf8'), { example: example => `./example-${example}.md` }))
for (const file of readdirSync(examples).filter(name => name.endsWith('.ts') && !name.endsWith('.test.ts'))) {
  const name = file.slice(0, -3)
  writeFileSync(`${to}example-${name}.md`, getExamplePage(name, './installation.md'))
}
