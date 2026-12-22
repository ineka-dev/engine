const files = import.meta.glob<string>(['../../../examples/*.ts', '!../../../examples/*.test.ts'], { query: '?raw', import: 'default' })

const MARKER = /^\s*\/\/ #(?:end)?region/

export interface Source {
  code: string
  /** Where the region starts, from 1. */
  line: number
}

/** The code of an example as a reader sees it, without the markers of the regions. */
export async function readSource(name: string, region = ''): Promise<Source> {
  const load = files[`../../../examples/${name}.ts`]
  if (!load)
    throw new Error(`There is no example "${name}"`)
  const lines = (await load()).trimEnd().split('\n')
  const start = region ? lines.findIndex(line => line.trim() === `// #region ${region}`) : 0
  return {
    code: `${lines.filter(line => !MARKER.test(line)).join('\n')}\n`,
    line: lines.slice(0, Math.max(0, start)).filter(line => !MARKER.test(line)).length + 1,
  }
}
