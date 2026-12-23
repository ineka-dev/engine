import type { ExampleInfo } from './examples'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GUIDES } from '../nav.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

declare const data: ExampleInfo[]
export { data }

/** The names that a file name does not give. */
const TITLES: Record<string, string> = {
  hello: 'Hello',
  input: 'Change the keys',
  sprites: 'Animated sprite',
  sound: 'Sound pads',
  tween: 'Easings',
  crowd: 'A crowd',
}

export default {
  watch: ['../../guide/*.md', '../../examples/*.ts'],
  /** Every example, in the order of the guides. */
  load(): ExampleInfo[] {
    const examples = new Map<string, ExampleInfo>()
    for (const { text, link } of GUIDES.flatMap(({ items }) => items)) {
      const path = `${ROOT}${link}${link.endsWith('/') ? 'index' : ''}.md`
      if (!existsSync(path))
        continue
      for (const [, tag] of readFileSync(path, 'utf8').matchAll(/<Example ([^\n]*?)\/>/g)) {
        const read = (key: string): string => new RegExp(`\\b${key}="([^"]*)"`).exec(tag)?.[1] ?? ''
        const name = read('name')
        const last = examples.get(name)
        examples.set(name, {
          name,
          title: TITLES[name] ?? name.replaceAll('-', ' ').replace(/^./, letter => letter.toUpperCase()),
          keys: last?.keys || read('keys'),
          touch: last?.touch || read('touch'),
          guide: last && last.guide !== 'What is Ineka?' ? last.guide : text,
          link: last && last.guide !== 'What is Ineka?' ? last.link : link.endsWith('/') ? link : `${link}.html`,
        })
      }
    }
    // One that no guide shows is still something to play with.
    for (const file of readdirSync(`${ROOT}examples`)) {
      const name = file.replace(/\.ts$/, '')
      if (file.endsWith('.ts') && !file.endsWith('.test.ts') && !examples.has(name))
        examples.set(name, { name, title: TITLES[name] ?? name.replaceAll('-', ' ').replace(/^./, letter => letter.toUpperCase()), keys: '', touch: '', guide: '', link: '' })
    }
    return [...examples.values()]
  },
}
