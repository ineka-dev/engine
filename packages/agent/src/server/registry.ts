import { chmodSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import process from 'node:process'

/** A development server that runs, as other programs of the same user can find it. */
export interface RunningServer {
  readonly url: string
  /** What proves that a program can read the files of this user. */
  readonly token: string
  readonly pid: number
  /** The folder of the game. */
  readonly root: string
  readonly startedAt: number
}

/** A folder that only this user can read. */
function getFolder(): string {
  const user = process.getuid?.()
  const folder = join(tmpdir(), user === undefined ? 'ineka' : `ineka-${user}`)
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  if (user !== undefined) {
    const { uid, mode } = lstatSync(folder)
    // Someone else could have made it first, in a folder that everyone can write to.
    if (uid !== user)
      throw new Error(`${folder} belongs to another user: remove it to connect agents to the game`)
    if ((mode & 0o077) !== 0)
      chmodSync(folder, 0o700)
  }
  return folder
}

/** Makes the server known to the other programs of this user. Returns a function that undoes it. */
export function register(server: RunningServer): () => void {
  const file = join(getFolder(), `server-${server.pid}-${new URL(server.url).port}.json`)
  writeFileSync(file, JSON.stringify(server), { mode: 0o600 })
  return () => rmSync(file, { force: true })
}

export function listServers(): RunningServer[] {
  const folder = getFolder()
  return readdirSync(folder).filter(name => name.startsWith('server-')).flatMap((name) => {
    const file = join(folder, name)
    try {
      const server = JSON.parse(readFileSync(file, 'utf8')) as RunningServer
      if (isRunning(server.pid))
        return server
    }
    catch {
      // Half written, or already removed.
      return []
    }
    rmSync(file, { force: true })
    return []
  })
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  }
  catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** The server of the game in a folder, or in one of the folders around or below it. The closest one, then the last started. */
export function findServer(cwd: string, servers: readonly RunningServer[] = listServers()): RunningServer | undefined {
  const from = resolve(cwd)
  const getDistance = (root: string): number => {
    if (root === from)
      return 0
    if (isInside(from, root) || isInside(root, from))
      return Math.abs(root.split(sep).length - from.split(sep).length)
    return Number.POSITIVE_INFINITY
  }
  return servers.filter(({ root }) => getDistance(root) < Number.POSITIVE_INFINITY)
    .sort((a, b) => getDistance(a.root) - getDistance(b.root) || b.startedAt - a.startedAt)[0]
}

function isInside(path: string, folder: string): boolean {
  return path.startsWith(folder.endsWith(sep) ? folder : folder + sep)
}
