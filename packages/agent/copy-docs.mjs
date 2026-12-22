// The guides go with the package: agents then read the ones of the version that is installed.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const from = fileURLToPath(new URL('../../apps/docs/guide/', import.meta.url))
const to = fileURLToPath(new URL('./docs/', import.meta.url))

rmSync(to, { recursive: true, force: true })
mkdirSync(to)
for (const name of readdirSync(from).filter(file => file.endsWith('.md')))
  cpSync(from + name, to + name)
