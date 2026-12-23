import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const START = '<!-- ineka:start -->'
const END = '<!-- ineka:end -->'
const SKILLS_FOLDERS = ['.claude/skills', '.agents/skills']
const SKILLS = fileURLToPath(new URL('../skills/', import.meta.url))

/** Tells the coding agents of a project about its game. It can run again, after an update. Returns what it did. */
export function init(root: string): string[] {
  const done: string[] = []
  const write = (file: string, text: string): void => {
    const path = join(root, file)
    const previous = existsSync(path) ? readFileSync(path, 'utf8') : null
    if (previous === text)
      return
    writeFileSync(path, text)
    done.push(`${previous === null ? 'Created' : 'Updated'} ${file}`)
  }

  write('.mcp.json', addServer(read(root, '.mcp.json')))
  write('AGENTS.md', addBlock(read(root, 'AGENTS.md') ?? '', getBlock(root)))

  // Claude Code reads its own file, which can include the other one.
  const claude = read(root, 'CLAUDE.md')
  if (claude === null)
    write('CLAUDE.md', '@AGENTS.md\n')
  else if (!claude.includes('AGENTS.md'))
    done.push('CLAUDE.md does not mention AGENTS.md: add a line with @AGENTS.md to it for Claude Code')

  for (const folder of SKILLS_FOLDERS) {
    for (const name of readdirSync(SKILLS)) {
      const target = join(root, folder, name)
      const isNew = !existsSync(target)
      mkdirSync(target, { recursive: true })
      cpSync(join(SKILLS, name), target, { recursive: true })
      if (isNew)
        done.push(`Created ${join(folder, name)}`)
    }
  }
  return done
}

/**
 * What the coding agents of a project miss, as sentences: {@link init} was never run, or was run by another version.
 * In a monorepo, the files can be in a folder above the game.
 */
export function checkSetup(root: string): string[] {
  const folder = findBlock(root)
  if (!folder)
    return [`Coding agents know nothing about Ineka in this project: run "npx ineka init"${getPlace(root)}, which writes AGENTS.md and the skills`]

  const text = read(folder, 'AGENTS.md')!
  const block = text.slice(text.indexOf(START) + START.length, text.indexOf(END))
  // A formatter can have moved the spaces.
  const isSame = (a: string, b: string): boolean => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()
  const isCurrent = isSame(block, getBlock(folder)) && SKILLS_FOLDERS.every(skills => readdirSync(SKILLS).every((name) => {
    // One that was removed is not missed.
    const skill = read(folder, join(skills, name, 'SKILL.md'))
    return skill === null || isSame(skill, readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8'))
  }))
  return isCurrent ? [] : [`AGENTS.md and the skills are from another version of @ineka/agent: run "npx ineka init" again${getPlace(folder)}`]
}

/** What {@link init} leaves to the developer, as sentences: it changes no code. */
export function getNextSteps(root: string): string[] {
  const steps: string[] = []
  const config = readdirSync(root).find(name => /^vite\.config\.[cm]?[jt]s$/.test(name))
  if (!config || !read(root, config)!.includes('inekaAgent'))
    steps.push('Add inekaAgent() from @ineka/agent to the plugins of vite.config.ts: agents can then play the game.')
  if (!read(root, 'package.json')?.includes('"@ineka/editor"'))
    steps.push('Install @ineka/editor and add engine.use(editorPlugin()) to the game: it shows nodes, performance and debug layers.')
  return steps
}

/** The closest folder whose agents were told about the game, up to the one of the repository. */
function findBlock(root: string): string | null {
  for (let folder = root; ; folder = dirname(folder)) {
    const text = read(folder, 'AGENTS.md')
    if (text !== null && text.includes(START) && text.indexOf(END) > text.indexOf(START))
      return folder
    if (existsSync(join(folder, '.git')) || dirname(folder) === folder)
      return null
  }
}

/** Where to run a command, when it is not where the server was started. */
function getPlace(folder: string): string {
  const path = relative(process.cwd(), folder)
  return path && ` in ${path}`
}

function read(root: string, file: string): string | null {
  const path = join(root, file)
  return existsSync(path) ? readFileSync(path, 'utf8') : null
}

/** Adds the MCP server to the ones of the project. */
export function addServer(text: string | null): string {
  let config: { mcpServers?: Record<string, unknown> }
  try {
    config = text === null ? {} : JSON.parse(text)
  }
  catch {
    throw new Error('.mcp.json is not valid JSON: fix it first')
  }
  const server = { type: 'stdio', command: 'npx', args: ['--no-install', 'ineka', 'mcp'] }
  if (JSON.stringify(config.mcpServers?.ineka) === JSON.stringify(server))
    return text!
  return `${JSON.stringify({ ...config, mcpServers: { ...config.mcpServers, ineka: server } }, null, 2)}\n`
}

/** Puts a block in a text, in place of the one of last time. The rest stays as it is. */
export function addBlock(text: string, block: string): string {
  const full = `${START}\n${block}\n${END}`
  const start = text.indexOf(START)
  const end = text.indexOf(END)
  if (start !== -1 && end > start)
    return text.slice(0, start) + full + text.slice(end + END.length)
  return `${text.trimEnd()}${text.trim() ? '\n\n' : ''}${full}\n`
}

/** Short on purpose: it is read at the start of every conversation. */
function getBlock(root: string): string {
  const installed = 'node_modules/@ineka/agent/docs'
  const docs = relative(root, fileURLToPath(new URL('../docs/', import.meta.url))).replaceAll('\\', '/')
  // The real folder can have the version in its name, and would be wrong after an update.
  const folder = docs.startsWith('..') || existsSync(join(root, installed)) ? installed : docs
  return `## The game engine

This game is made with Ineka. It differs from the engines you know: nodes are integers, their data is in arrays (\`transform.data.x[node]\`), and systems do the work. The guides of the installed version are in \`${folder}\`. Read the one about what you change before you write code: \`queries\` (nodes, traits and systems), \`scenes\`, \`physics\`, \`collision\`, \`input\`, \`rendering\`, \`three\` (3D), \`camera\`, \`audio\`, \`assets\`, \`tween\`, \`testing\`, \`performance\`, \`editor\`, \`agents\`.

A change to the game is done once it was played. \`npx ineka\` lists what you can ask of the running game: look at it, change its values, advance it by exact steps with keys held, measure its speed, and see what happened. The \`ineka\` MCP server has the same tools. Without a browser, write a test with \`createTestGame\` of \`@ineka/test\`.

Before you write a tool to measure, debug or cheat, look at what is there: \`@ineka/editor\` opens on top of the game with its nodes and values, a performance window, debug layers (\`engine.debugLayers\`) and a console. \`addCommand\` adds a command of this game to it, which \`npx ineka command\` can run too. A release has nothing of it. If the game has no editor yet, add it when you set up the project.`
}
