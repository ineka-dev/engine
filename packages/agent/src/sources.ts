/** Where a function starts in a file that the server gave to the page. Lines and columns start at 1. */
export interface Place {
  readonly url: string
  readonly line: number
  readonly column: number
}

/** The same place in the files of the developer. */
export interface Origin {
  /** Such as `src/enemies.ts:12`, from the folder of the game. */
  readonly at: string
  /** What is written there. */
  readonly text?: string
}

interface SourceMap {
  readonly sources: readonly string[]
  readonly sourcesContent?: readonly (string | null)[]
  readonly sourceRoot?: string
  readonly mappings: string
}

const MARK = '//# sourceMappingURL='
const MAX_TEXT = 60
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/**
 * Finds the files of the developer: Vite changes each file before it gives it to the page, and puts
 * packages together.
 */
export async function locate(places: readonly Place[], base: string): Promise<Origin[]> {
  const found = new Map<Place, Origin>()
  await Promise.all([...new Set(places.map(({ url }) => url))].map(async (url) => {
    const inFile = places.filter(place => place.url === url)
    const file = toPath(url, base)
    const map = await readMap(url)
    const originals = map ? findOriginals(map.mappings, inFile) : []
    inFile.forEach((place, index) => {
      const original = originals[index]
      const source = original && map!.sources[original.source]
      if (!source)
        return found.set(place, { at: `${file}:${place.line}` })
      const text = map!.sourcesContent?.[original.source]?.split('\n', original.line)[original.line - 1]?.trim()
      found.set(place, { at: `${join(file, `${map!.sourceRoot ?? ''}${source}`)}:${original.line}`, text: text && text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text })
    })
  }))
  return places.map(place => found.get(place)!)
}

async function readMap(url: string): Promise<SourceMap | null> {
  try {
    const text = await (await fetch(url, { redirect: 'error' })).text()
    const start = text.lastIndexOf(MARK)
    if (start === -1)
      return null
    const address = new URL(text.slice(start + MARK.length).split(/\s/, 1)[0], url)
    // A file from somewhere else must not make the server ask for any address.
    if (address.protocol !== 'data:' && address.origin !== new URL(url).origin)
      return null
    const map = await (await fetch(address, { redirect: 'error' })).json()
    return typeof map.mappings === 'string' ? map : null
  }
  catch {
    return null
  }
}

/** The file of an address, from the folder of the game. Files that are somewhere else have their whole path. */
function toPath(url: string, base: string): string {
  const { pathname } = new URL(url)
  const path = decodeURI(pathname.startsWith(base) ? pathname.slice(base.length) : pathname).replace(/^\//, '')
  // On Windows, it starts with the letter of a disk.
  return path.startsWith('@fs/') ? path.slice(4).replace(/^(?![a-z]:)\/?/i, '/') : path
}

/** What is above the folder of the game keeps its `..`, which an address would lose. */
function join(file: string, source: string): string {
  if (/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(source))
    return source
  const path = file.split('/').slice(0, -1)
  for (const part of source.split('/')) {
    if (part === '..' && path.length > 0 && path.at(-1) !== '..')
      path.pop()
    else if (part !== '.' && part !== '')
      path.push(part)
  }
  return path.join('/')
}

/** Reads the mappings of a source map: for each place, the last one that starts before it in its line. */
function findOriginals(mappings: string, places: readonly Place[]): ({ source: number, line: number } | undefined)[] {
  const found: ({ source: number, line: number } | undefined)[] = places.map(() => undefined)
  /** The column in the file, then the source, and the line and the column in it. Each number adds to the one before. */
  const state = [0, 0, 0, 0]
  let line = 1
  let field = 0
  let value = 0
  let shift = 0
  const getHere = (): number[] => places.flatMap((place, index) => place.line === line ? [index] : [])
  let here = getHere()
  for (let i = 0; i <= mappings.length; i++) {
    const letter = mappings[i]
    if (letter === ',' || letter === ';' || letter === undefined) {
      if (field >= 4) {
        for (const index of here) {
          if (places[index].column > state[0])
            found[index] = { source: state[1], line: state[2] + 1 }
        }
      }
      field = 0
      if (letter === ';') {
        state[0] = 0
        line++
        here = getHere()
      }
      continue
    }
    const digit = DIGITS.indexOf(letter)
    value |= (digit & 31) << shift
    shift += 5
    if (digit & 32)
      continue
    if (field < 4)
      state[field] += value & 1 ? -(value >>> 1) : value >>> 1
    field++
    value = shift = 0
  }
  return found
}
