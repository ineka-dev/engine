// The guides go with the package: agents then read the ones of the version that is installed.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const from = fileURLToPath(new URL('../../apps/docs/guide/', import.meta.url))
const examples = fileURLToPath(new URL('../../apps/docs/examples/', import.meta.url))
const to = fileURLToPath(new URL('./docs/', import.meta.url))

rmSync(to, { recursive: true, force: true })
mkdirSync(to)
for (const name of readdirSync(from).filter(file => file.endsWith('.md')))
  writeFileSync(to + name, readFileSync(from + name, 'utf8').replace(/^<Example\s([^>]*)\/>$/gm, readExample))

/** The site runs these games in the page. Here is their code. */
function readExample(_, attributes) {
  const { name, region, code } = Object.fromEntries(Array.from(attributes.matchAll(/(\w+)="([^"]*)"/g), ([, key, value]) => [key, value]))
  let source = readFileSync(`${examples}${name}.ts`, 'utf8').trimEnd()
  if (code === 'false')
    return ''
  if (region) {
    source = source.split(`// #region ${region}\n`)[1].split(/\n *\/\/ #endregion/)[0].trimEnd()
    const indent = Math.min(...source.split('\n').filter(Boolean).map(line => line.search(/\S/)))
    source = source.split('\n').map(line => line.slice(indent)).join('\n')
  }
  return `\`\`\`ts\n${source.replace(/^ *\/\/ #(?:end)?region.*\n/gm, '')}\n\`\`\``
}
