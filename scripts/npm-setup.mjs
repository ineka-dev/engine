// Prepares npm so that GitHub can publish the packages without a token. Run it once, and again after
// you add a package:
//
//   npm login
//   pnpm release:setup             does it
//   pnpm release:setup --dry-run   only says what it would do
//
// npm only lets GitHub publish a package that exists. A new one gets an empty version 0.0.0 first.
// Then the release workflow has 2 days to publish once, or npm forgets the permission.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const REPOSITORY = 'ineka-dev/engine'
const WORKFLOW = 'release.yml'
const REGISTRY = 'https://registry.npmjs.org'

const isDryRun = process.argv.includes('--dry-run')
const folder = fileURLToPath(new URL('../packages', import.meta.url))
const packages = readdirSync(folder)
  .map(name => JSON.parse(readFileSync(join(folder, name, 'package.json'), 'utf8')))
  .filter(({ private: isPrivate }) => !isPrivate)

/** `npm trust` needs npm 11.15, which is newer than the one of many Node.js versions. */
function npm(args, options = {}) {
  return spawnSync('npx', ['--yes', 'npm@12', ...args, '--registry', REGISTRY], { cwd: tmpdir(), encoding: 'utf8', shell: process.platform === 'win32', ...options })
}

async function isOnNpm(name) {
  const { status } = await fetch(`${REGISTRY}/${name.replace('/', '%2f')}`, { method: 'HEAD' })
  if (status !== 200 && status !== 404)
    throw new Error(`npm answers ${status} for ${name}: try again later`)
  return status === 200
}

/** Shows what npm asks, such as the second factor. */
function run(args, cwd) {
  const { status } = npm(args, { stdio: 'inherit', ...cwd && { cwd } })
  return status === 0
}

function reserve({ name, description, license, homepage, repository }) {
  const empty = mkdtempSync(join(tmpdir(), 'ineka-npm-'))
  try {
    const { url } = repository
    writeFileSync(join(empty, 'package.json'), JSON.stringify({ name, version: '0.0.0', description, license, homepage, repository: { ...repository, url: `git+${url}` } }, null, 2))
    writeFileSync(join(empty, 'README.md'), `# ${name}\n\nThis version is empty. The first one comes soon: ${homepage}\n`)
    return run(['publish', '--access', 'public', ...isDryRun ? ['--dry-run'] : []], empty)
  }
  finally {
    rmSync(empty, { recursive: true })
  }
}

const { stdout, status } = npm(['whoami'])
if (status !== 0 && !isDryRun) {
  console.error('You are not logged in to npm. Run "npm login" first, with an account that can publish @ineka.')
  process.exit(1)
}
console.log(status === 0 ? `Logged in to npm as ${stdout.trim()}.` : 'Not logged in to npm.')
console.log('npm will ask for your second factor. Choose "do not ask again for 5 minutes" to answer once.\n')

const isKnown = await Promise.all(packages.map(({ name }) => isOnNpm(name)))
const failed = []
for (const [index, manifest] of packages.entries()) {
  const { name } = manifest
  console.log(`--- ${name}`)
  if (!isKnown[index] && !reserve(manifest)) {
    failed.push(name)
    continue
  }
  const list = isDryRun ? null : npm(['trust', 'list', name, '--json'], { stdio: ['inherit', 'pipe', 'inherit'] })
  if (list?.status === 0 && list.stdout.includes(REPOSITORY)) {
    console.log('GitHub can already publish it.')
    continue
  }
  if (!run(['trust', 'github', name, '--file', WORKFLOW, '--repo', REPOSITORY, '--allow-publish', '--yes', ...isDryRun ? ['--dry-run'] : []]))
    failed.push(name)
  // npm refuses many of these in a row.
  await new Promise(resolve => setTimeout(resolve, isDryRun ? 0 : 2000))
}

if (failed.length > 0) {
  console.error(`\nThis did not work for ${failed.join(', ')}. Run the command again: it skips what is done.`)
  process.exit(1)
}
console.log(isDryRun ? '\nNothing was changed.' : '\nGitHub can publish all the packages. Merge the pull request "Version Packages" within 2 days.')
