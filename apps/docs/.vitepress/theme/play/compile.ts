import type { Game, Setup } from './player'

/** What an example can import. Each one is loaded when the code needs it. */
const MODULES: Record<string, () => Promise<object>> = {
  '@ineka/actions': () => import('@ineka/actions'),
  '@ineka/assets': () => import('@ineka/assets'),
  '@ineka/camera': () => import('@ineka/camera'),
  '@ineka/collision': () => import('@ineka/collision'),
  '@ineka/editor': () => import('@ineka/editor/always'),
  '@ineka/editor/always': () => import('@ineka/editor/always'),
  '@ineka/engine': () => import('@ineka/engine'),
  '@ineka/gamepad': () => import('@ineka/gamepad'),
  '@ineka/howler': () => import('@ineka/howler'),
  '@ineka/keyboard': () => import('@ineka/keyboard'),
  '@ineka/physics': () => import('@ineka/physics'),
  '@ineka/pixi': () => import('@ineka/pixi'),
  '@ineka/pointer': () => import('@ineka/pointer'),
  '@ineka/scene': () => import('@ineka/scene'),
  '@ineka/three': () => import('@ineka/three'),
  '@ineka/tween': () => import('@ineka/tween'),
  'howler': () => import('howler'),
  'pixi.js': () => import('pixi.js'),
  'three': () => import('three'),
}

/** Turns the TypeScript that somebody has written into a game. */
export async function compile(code: string): Promise<Game> {
  const { transform } = await import('sucrase')
  const script = transform(code.replaceAll('import.meta.env.BASE_URL', JSON.stringify(import.meta.env.BASE_URL)), { transforms: ['typescript', 'imports'], production: true }).code

  const modules = new Map<string, object>()
  await Promise.all(Array.from(script.matchAll(/\brequire\('([^']+)'\)/g), async ([, name]) => {
    if (!MODULES[name])
      throw new Error(`"${name}" is not in the playground. It has ${Object.keys(MODULES).join(', ')}`)
    const module = await MODULES[name]()
    modules.set(name, { ...('default' in module ? module.default as object : {}), ...module })
  }))

  const exports: { setup?: Setup } = {}
  // eslint-disable-next-line no-new-func -- That is what a playground does: the code is the one of the reader.
  new Function('require', 'exports', script)((name: string) => modules.get(name), exports)
  if (typeof exports.setup !== 'function')
    throw new Error('The game starts with "export function setup(engine: Engine)", and there is none')
  return { setup: exports.setup, is3D: modules.has('@ineka/three') }
}
