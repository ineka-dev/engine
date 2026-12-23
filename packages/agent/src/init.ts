import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const START = '<!-- ineka:start -->'
const END = '<!-- ineka:end -->'
const SKILLS_FOLDERS = ['.claude/skills', '.agents/skills']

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

  const skills = fileURLToPath(new URL('../skills/', import.meta.url))
  for (const folder of SKILLS_FOLDERS) {
    for (const name of readdirSync(skills)) {
      const target = join(root, folder, name)
      const isNew = !existsSync(target)
      mkdirSync(target, { recursive: true })
      cpSync(join(skills, name), target, { recursive: true })
      if (isNew)
        done.push(`Created ${join(folder, name)}`)
    }
  }
  return done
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
  const docs = relative(root, fileURLToPath(new URL('../docs/', import.meta.url))).replaceAll('\\', '/')
  const folder = docs.startsWith('..') ? 'node_modules/@ineka/agent/docs' : docs
  return `## The game engine

This game is made with Ineka. It differs from the engines you know: nodes are integers, their data is in arrays (\`transform.data.x[node]\`), and systems do the work. The guides of the installed version are in \`${folder}\`. Read the one about what you change before you write code: \`queries\` (nodes, traits and systems), \`scenes\`, \`physics\`, \`collision\`, \`input\`, \`rendering\`, \`three\` (3D), \`camera\`, \`audio\`, \`assets\`, \`tween\`, \`testing\`.

A change to the game is done once it was played. \`npx ineka\` lists what you can ask of the running game: look at it, change its values, advance it by exact steps with keys held, and see what happened. The \`ineka\` MCP server has the same tools. Without a browser, write a test with \`createTestGame\` of \`@ineka/test\`.`
}
