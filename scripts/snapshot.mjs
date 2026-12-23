// Puts the packages of this repository in a game, to try a change before it is on npm.
//
//   pnpm snapshot ../my-game engine pixi editor    adds these packages
//   pnpm snapshot ../my-game                       updates the ones that the game has
//
// They become files in `vendor/ineka` of the game, which can be committed with it.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const DEV_PACKAGES = ['@ineka/agent', '@ineka/test']
const FOLDER = 'vendor/ineka'

const root = fileURLToPath(new URL('..', import.meta.url))
const readJson = file => JSON.parse(readFileSync(file, 'utf8'))
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
/** The one that runs this script. It is a file for Node, or a program of its own. */
function pnpm(cwd, ...args) {
  const path = process.env.npm_execpath
  const [command, ...first] = /\.[cm]?js$/.test(path) ? [process.execPath, path] : [path]
  execFileSync(command, [...first, ...args], { cwd, stdio: ['ignore', 'pipe', 'inherit'] })
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

const [target, ...names] = process.argv.slice(2)
if (!target || !process.env.npm_execpath)
  fail('Usage: pnpm snapshot <folder of the game> [engine pixi editor …]')
const game = resolve(process.env.INIT_CWD ?? process.cwd(), target)
const gameFile = join(game, 'package.json')
if (!existsSync(gameFile))
  fail(`There is no package.json in ${game}: create the project first`)

const packages = new Map(readdirSync(join(root, 'packages')).map((name) => {
  const folder = join(root, 'packages', name)
  const manifest = readJson(join(folder, 'package.json'))
  return [manifest.name, { folder, manifest }]
}))
const gameManifest = readJson(gameFile)
const groups = ['dependencies', 'devDependencies'].map(group => gameManifest[group] ??= {})

const wanted = new Set([
  ...names.map(name => name.startsWith('@ineka/') ? name : `@ineka/${name}`),
  ...groups.flatMap(group => Object.keys(group)).filter(name => name.startsWith('@ineka/')),
])
if (wanted.size === 0)
  fail('The game has no package of Ineka yet: name the ones to add, such as engine pixi editor')
// A set also goes through what is added on the way: a package can need another one, which is not on npm either.
for (const name of wanted) {
  const { manifest } = packages.get(name) ?? fail(`There is no ${name}. There are ${[...packages.keys()].join(', ')}`)
  Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })
    .filter(other => packages.has(other) && !manifest.peerDependenciesMeta?.[other]?.optional)
    .forEach(other => wanted.add(other))
}

// Another version each time. With the same one, `npm install` keeps the old files when the game was played since the last
// install, and the new lock file came with `git pull`: Vite writes in `node_modules`, so npm no longer trusts its own list
// of what is there, and believes the lock file.
const time = new Date().toISOString().replace(/\D/g, '').slice(0, 14)
const getVersion = name => packages.get(name).manifest.version.replace(/\d+$/, time)

console.log('Building the packages')
pnpm(root, 'exec', 'turbo', 'run', 'build', '--filter=./packages/*')

const temporary = mkdtempSync(join(tmpdir(), 'ineka-snapshot-'))
const files = new Map()
try {
  mkdirSync(join(game, FOLDER), { recursive: true })
  for (const name of wanted) {
    const folder = join(temporary, name.slice('@ineka/'.length))
    mkdirSync(folder)
    pnpm(packages.get(name).folder, 'pack', '--pack-destination', folder)
    const [archive] = readdirSync(folder)
    execFileSync('tar', ['-xzf', archive], { cwd: folder })

    const file = join(folder, 'package', 'package.json')
    const manifest = readJson(file)
    manifest.version = getVersion(name)
    for (const group of [manifest.dependencies, manifest.peerDependencies]) {
      for (const other of Object.keys(group ?? {}).filter(key => packages.has(key)))
        group[other] = `^${getVersion(other)}`
    }
    writeJson(file, manifest)
    files.set(name, `ineka-${name.slice('@ineka/'.length)}-${manifest.version}.tgz`)
    execFileSync('tar', ['-czf', files.get(name), 'package'], { cwd: folder })
    writeFileSync(join(game, FOLDER, files.get(name)), readFileSync(join(folder, files.get(name))))
  }
}
finally {
  rmSync(temporary, { recursive: true, force: true })
}

for (const [name, file] of files) {
  const group = groups.find(entries => name in entries) ?? groups[DEV_PACKAGES.includes(name) ? 1 : 0]
  group[name] = `file:${FOLDER}/${file}`
}
for (const group of ['dependencies', 'devDependencies'])
  gameManifest[group] = Object.fromEntries(Object.entries(gameManifest[group]).sort(([a], [b]) => a < b ? -1 : 1))
writeJson(gameFile, gameManifest)
readdirSync(join(game, FOLDER))
  .filter(file => /^ineka-.*\.tgz$/.test(file) && ![...files.values()].includes(file))
  .forEach(file => rmSync(join(game, FOLDER, file)))

console.log(`${[...files.keys()].join(', ')} are in ${relative(process.cwd(), join(game, FOLDER))}. Now run "npm install" in the game.`)
