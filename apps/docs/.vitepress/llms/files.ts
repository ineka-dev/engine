import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GUIDES, PACKAGES } from '../nav.ts'
import { getDescription, readExample, readExampleFile, SITE, toMarkdown } from './markdown.ts'

/**
 * What the site serves to AI tools, see https://llmstxt.org:
 *
 * - `llms.txt`: what to know about Ineka, and where to read more;
 * - `llms-full.txt`: all the guides in one file;
 * - each page as Markdown, at its address with `.md` in place of `.html`;
 * - `api/<package>.md`: the whole reference of one package;
 * - `examples/<name>.md`: the whole code of one example.
 */

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const GITHUB = 'https://github.com/ineka-dev/engine'

/** The examples, with what each one shows. */
const GAMES: Record<string, string> = {
  hello: 'One node, one trait, one system',
  breakout: 'A whole Breakout: paddle, ball, bricks, score, lives, restart',
  platformer: 'A player that runs and jumps, one-way platforms, enemies to stomp',
  shooting: 'A ship that shoots, waves of enemies, hits',
  collision: 'Walls that stop the player, coins to take, slow ground',
  physics: 'A pile of balls that a click pushes away',
  tank: 'In 3D: a tank that drives around walls, with a turret that aims at the pointer',
  camera: 'A camera that follows the player in a large world, and zooms',
  sprites: 'An animated character from a spritesheet',
  tween: 'Seven easings side by side',
  input: 'A key that the player can change',
  sound: 'Sounds that play on a key',
  crowd: 'Enemies that chase the player and keep apart from each other',
}

const read = (path: string): string => readFileSync(ROOT + path, 'utf8')

function list(folder: string, options?: { recursive: boolean }): string[] {
  // The API is generated: `pnpm docs:generate`.
  if (!existsSync(ROOT + folder))
    return []
  return readdirSync(ROOT + folder, { ...options, encoding: 'utf8' }).map(file => file.replaceAll('\\', '/')).sort()
}

/** The content of one file, or undefined if the site has no such file. */
export function getFile(path: string, site = SITE): string | undefined {
  return getPaths().includes(path) ? render(path, site) : undefined
}

export function getPaths(): string[] {
  return [
    'llms.txt',
    'llms-full.txt',
    'index.md',
    ...list('guide').filter(file => file.endsWith('.md')).map(file => `guide/${file}`),
    ...list('examples').filter(isExample).map(file => `examples/${file.replace(/\.ts$/, '.md')}`),
    ...PACKAGES.filter(({ name }) => existsSync(`${ROOT}api/${name}`)).map(({ name }) => `api/${name}.md`),
    ...list('api', { recursive: true }).filter(file => file.endsWith('.md')).map(file => `api/${file}`),
  ]
}

function isExample(file: string): boolean {
  return file.endsWith('.ts') && !file.endsWith('.test.ts')
}

function render(path: string, site: string): string {
  const [folder, name] = path.split(/[/.]/)
  if (path === 'llms.txt')
    return getIndex(site)
  if (path === 'llms-full.txt')
    return getAllGuides(site)
  if (path === 'index.md')
    return getHome(site)
  if (folder === 'guide')
    return getGuide(path, site)
  if (folder === 'examples')
    return getExample(name, site)
  return path === `api/${name}.md` && name !== 'index' ? getPackage(name, site) : getApiPage(path, site)
}

/** `./physics#push-a-body` in `guide/scenes.md` is `<site>guide/physics.md#push-a-body`. */
function getLink(site: string, page: string): (href: string) => string {
  return (href) => {
    const url = new URL(href, site + page)
    if (url.pathname.endsWith('/'))
      url.pathname += 'index.md'
    else if (!/\.\w+$/.test(url.pathname))
      url.pathname += '.md'
    return url.href.replace(/\.html(?=#|$)/, '.md')
  }
}

function getGuide(path: string, site: string): string {
  return toMarkdown(read(path), { site, link: getLink(site, path) })
}

function getIndex(site: string): string {
  const intro = toMarkdown(read('.vitepress/llms/intro.md'), { site, link: getLink(site, '') })
  const guides = GUIDES.map(({ text, items }) => `## ${text}\n\n${items.map((item) => {
    const path = getGuidePath(item.link)
    return `- [${item.text}](${site}${path}): ${getDescription(read(path))}`
  }).join('\n')}\n`)
  return [
    intro,
    ...guides,
    `## Examples\n\nEach one is a whole \`src/game.ts\`, to run with the \`main.ts\` above.\n\n${
      Object.entries(GAMES).map(([name, text]) => `- [${name}](${site}examples/${name}.md): ${text}`).join('\n')}\n`,
    `## API reference\n\nEach file has everything that one package exports, with the types.\n\n${
      PACKAGES.map(({ name, text }) => `- [@ineka/${name}](${site}api/${name}.md): ${text}`).join('\n')}\n`,
    `## More\n\n- [All the guides in one file](${site}llms-full.txt): Large. Read it when you can hold all of it, or search in it\n- [Source code](${GITHUB}): The packages, their tests and an example game\n`,
  ].join('\n')
}

function getAllGuides(site: string): string {
  const pages = GUIDES.flatMap(({ items }) => items).map(({ link }) => {
    const path = getGuidePath(link)
    return `<!-- ${site}${path} -->\n\n${getGuide(path, site)}`
  })
  return `# Ineka: all the guides\n\nThe index, with the API reference of each package, is at ${site}llms.txt\n\n${pages.join('\n---\n\n')}`
}

function getHome(site: string): string {
  const packages = PACKAGES.map(({ name, text }) => `- [@ineka/${name}](${site}api/${name}.md): ${text}`).join('\n')
  return `# Ineka

A small 2D game engine for TypeScript, with an editor inside the running game. For an AI tool, the place to start is ${site}llms.txt

${toMarkdown(read('index.md'), { site, link: getLink(site, '') })}
## Packages

${packages}
`
}

function getGuidePath(link: string): string {
  return `${link.slice(1)}${link.endsWith('/') ? 'index' : ''}.md`
}

function getExample(name: string, site: string): string {
  return `# Example: ${name}

A whole \`src/game.ts\`. To run it, use the \`src/main.ts\` of ${site}guide/installation.md

\`\`\`ts
${readExample(readExampleFile(name))}\`\`\`
`
}

/** TypeDoc makes a page for each name. This is one of them, without what only helps in a browser. */
function getApiPage(path: string, site: string): string {
  const link = getLink(site, path)
  return cleanApi(read(path)).replace(/\]\(([^)\s]+\.md(?:#[^)\s]*)?)\)/g, (_, href: string) => `](${link(href)})`)
}

/** All the pages of a package in one, so that an agent asks once. */
function getPackage(name: string, site: string): string {
  const { text, guide } = PACKAGES.find(item => item.name === name)!
  const [page, anchor] = guide.split('#')
  const pages = list(`api/${name}/src`, { recursive: true })
    .filter(file => file.endsWith('.md') && file !== 'index.md')
    .map(file => cleanApi(read(`api/${name}/src/${file}`))
      // The names say enough: the types are in this file, or in the one of the engine.
      .replace(/\[([^\]]+)\]\((?!https?:)[^)\s]+\)/g, '$1')
      .replace(/^(#+ )/gm, '#$1'))
  return `# @ineka/${name}\n\n${text}. The guide is ${site}guide/${page}.md${anchor ? `#${anchor}` : ''}\n\n${pages.join('\n')}`
}

export function cleanApi(source: string): string {
  return `${source
    // Where the page is in the site.
    .replace(/^\[ineka-monorepo\].*\n/, '')
    .replace(/^# ineka-monorepo$/m, '# API reference')
    .replace(/^# (\w+)\/src$/m, '# @ineka/$1')
    .replace(/^(- \[)(\w+)\/src(\])/gm, '$1@ineka/$2$3')
    .replace(/^Defined in: .*\n/gm, '')
    .replace(/<a id="[^"]*"><\/a> /g, '')
    // TypeDoc writes a signature as a quote, with each name in its own code: here it is only code.
    .replace(/^> .*/gm, line => line.includes('**') ? getSignature(line) : line)
    .replace(/\\([<>{}])/g, '$1')
    .replaceAll('`Int32Array`<`ArrayBufferLike`>', '`Int32Array`')
    // The class that a member comes from.
    .replace(/^#{2,6} (?:Overrides|Inherited from|Implementation of)\n+.*\n/gm, '')
    .replace(/^\*{3}\n/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`
}

function getSignature(line: string): string {
  const code = line.slice(2)
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/\\([<>{}[\]|_*])/g, '$1')
  return `\`\`\`ts\n${code}\n\`\`\``
}
