// The guides go with the package: agents then read the ones of the version that is installed.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { toMarkdown } from '../../apps/docs/.vitepress/llms/markdown.ts'

const from = fileURLToPath(new URL('../../apps/docs/guide/', import.meta.url))
const to = fileURLToPath(new URL('./docs/', import.meta.url))

rmSync(to, { recursive: true, force: true })
mkdirSync(to)
for (const name of readdirSync(from).filter(file => file.endsWith('.md')))
  writeFileSync(to + name, toMarkdown(readFileSync(from + name, 'utf8')))
