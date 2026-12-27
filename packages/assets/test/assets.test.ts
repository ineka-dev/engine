import type { AssetLoader } from '@ineka/engine'
import { Engine } from '@ineka/engine'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AssetLoadError, assetsPlugin, findAsset, getAsset, loadAssets, textLoader, unloadAssets } from '../src'

interface Picture { url: string }

/** The answers of the loader that are still to come, by URL. */
let pending: Map<string, { resolve: () => void, reject: (error: unknown) => void }>
let pictures: { load: ReturnType<typeof vi.fn<(url: string) => Promise<Picture>>>, unload: ReturnType<typeof vi.fn<(asset: Picture) => void>> } & AssetLoader<Picture>
let engine: Engine

beforeEach(() => {
  pending = new Map()
  pictures = {
    extensions: ['png', 'jpeg'],
    load: vi.fn(url => new Promise<Picture>((resolve, reject) => pending.set(url, { resolve: () => resolve({ url }), reject }))),
    unload: vi.fn(),
  }
  engine = new Engine().use(assetsPlugin({ loaders: [pictures] }))
})
afterEach(() => void vi.unstubAllGlobals())

const finish = (url: string): void => pending.get(url)!.resolve()
const unloaded = (): string[] => pictures.unload.mock.calls.map(([{ url }]) => url)
const get = (name: string): unknown => engine.context.assets?.get(name)

function stubFetch(files: Record<string, string>): ReturnType<typeof vi.fn> {
  const fetch = vi.fn(async (url: string) => url in files ? new Response(files[url]) : new Response('', { status: 404, statusText: 'Not Found' }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

/** What a load fails with. */
async function getError(promise: Promise<unknown>): Promise<AssetLoadError> {
  const error = await promise.then(() => null, error => error)
  expect(error).toBeInstanceOf(AssetLoadError)
  return error
}

it('loads files with the loader of their extension, and gives them by name', async () => {
  stubFetch({ 'level.json': '{"width":3}', 'story.txt?v=2#top': 'Once' })
  const progress: string[] = []
  const loading = loadAssets(engine, { hero: 'img/hero.PNG?v=1.2#x', level: 'level.json', story: 'story.txt?v=2#top' }, { onProgress: (done, total) => progress.push(`${done}/${total}`) })
  expect(get('hero')).toBeUndefined()
  expect(() => getAsset(engine, 'hero')).toThrow('"hero" is not loaded')
  expect(findAsset(engine, 'hero')).toBe(undefined)
  finish('img/hero.PNG?v=1.2#x')

  const { hero, level } = await loading
  expect(hero).toEqual({ url: 'img/hero.PNG?v=1.2#x' })
  expect(level).toEqual({ width: 3 })
  expect(getAsset<string>(engine, 'story')).toBe('Once')
  expect(findAsset<string>(engine, 'story')).toBe('Once')
  expect(get('hero')).toBe(hero)
  expect(progress).toEqual(['0/3', '1/3', '2/3', '3/3'])
  expect(await loadAssets(engine, {})).toEqual({})
})

it('reads data URLs, and URLs whose loader is given', async () => {
  const url = 'data:image/jpeg;base64,AAAA'
  const loading = loadAssets(engine, { photo: url, avatar: { src: 'api/avatar/12', loader: pictures }, note: { src: 'note', loader: { extensions: [], load: async () => 7 } } })
  finish(url)
  finish('api/avatar/12')
  const { avatar, note } = await loading
  // Their types are known.
  expect([avatar.url, note.toFixed(1)]).toEqual(['api/avatar/12', '7.0'])
  expect((await loadAssets(engine, { hello: 'data:,hello%20you' })).hello).toBe('hello you')
})

it('adds the base path to relative URLs only', async () => {
  engine.uninstall('assets')
  engine.use(assetsPlugin({ loaders: [pictures], basePath: 'https://cdn.example.com/game/' }))
  void loadAssets(engine, { a: 'a.png', b: '/b.png', c: 'http://other.com/c.png', d: '//other.com/d.png', e: 'data:image/png,e' })
  expect([...pending.keys()]).toEqual(['https://cdn.example.com/game/a.png', '/b.png', 'http://other.com/c.png', '//other.com/d.png', 'data:image/png,e'])
})

it('downloads a file once, whatever its names and whoever asks', async () => {
  const loads = [
    loadAssets(engine, { hero: 'hero.png', twin: 'hero.png' }),
    loadAssets(engine, { hero: 'hero.png' }, { group: 'level1' }),
  ]
  finish('hero.png')
  await Promise.all(loads)
  const { again } = await loadAssets(engine, { again: 'hero.png' })
  expect(pictures.load).toHaveBeenCalledTimes(1)
  expect(again).toBe(get('hero'))
  // Another loader gives something else.
  stubFetch({ 'hero.png': 'bytes' })
  expect((await loadAssets(engine, { bytes: { src: 'hero.png', loader: textLoader } })).bytes).toBe('bytes')
})

it('refuses a name that is used by another file, before loading anything', async () => {
  void loadAssets(engine, { bg: 'forest.png' }, { group: 'level1' })
  await expect(loadAssets(engine, { other: 'other.png', bg: 'cave.png' })).rejects.toThrow('"bg" is already used for forest.png')
  expect([...pending.keys()]).toEqual(['forest.png'])
})

it('tries the other versions of a file', async () => {
  const loading = loadAssets(engine, { theme: ['theme.xyz', 'theme.png', 'theme.jpeg'] })
  await vi.waitFor(() => pending.get('theme.png')!.reject(new Error('unknown format')))
  await vi.waitFor(() => finish('theme.jpeg'))
  expect((await loading).theme).toEqual({ url: 'theme.jpeg' })
})

it('tells all that has failed, keeps the rest, and can try again', async () => {
  const fetch = stubFetch({ 'page.json': '<!doctype html>', 'broken.json': '{', 'good.txt': 'good' })
  const cause = new Error('broken picture')
  const files = { a: 'a.png', b: 'b.json', page: 'page.json', broken: 'broken.json', model: 'model.obj', bare: 'bare', none: [], good: 'good.txt' }
  const progress = vi.fn()
  const loading = loadAssets(engine, files, { onProgress: progress })
  pending.get('a.png')!.reject(cause)

  const error = await getError(loading)
  expect(error.failures.map(({ name, urls }) => [name, ...urls])).toEqual([['a', 'a.png'], ['b', 'b.json'], ['page', 'page.json'], ['broken', 'broken.json'], ['model', 'model.obj'], ['bare', 'bare'], ['none']])
  expect(error.failures[0].error.cause).toBe(cause)
  for (const part of ['7 assets', 'a (a.png): broken picture', '404 Not Found', 'the file may not exist', 'not valid JSON', 'no loader for the extension .obj', 'without extension', 'there is no URL'])
    expect(error.message).toContain(part)
  expect(progress).toHaveBeenLastCalledWith(8, 8)
  expect(get('good')).toBe('good')
  expect(get('a')).toBeUndefined()

  const retry = loadAssets(engine, { a: 'a.png', good: 'good.txt' })
  finish('a.png')
  expect(await retry).toEqual({ a: { url: 'a.png' }, good: 'good' })
  expect(fetch.mock.calls.filter(([url]) => url === 'good.txt')).toHaveLength(1)
})

it('keeps what another group needs', async () => {
  const loads = [
    loadAssets(engine, { hero: 'hero.png', forest: 'forest.png' }, { group: 'level1' }),
    // Twice in the same group is the same as once.
    loadAssets(engine, { hero: 'hero.png' }, { group: 'level1' }),
    loadAssets(engine, { hero: 'hero.png', rock: 'forest.png', cave: 'cave.png' }, { group: 'level2' }),
  ]
  for (const url of pending.keys())
    finish(url)
  await Promise.all(loads)

  unloadAssets(engine, 'level1')
  unloadAssets(engine, 'level1')
  unloadAssets(engine, 'unknown')
  expect(unloaded()).toEqual([])
  expect([get('forest'), get('hero'), get('rock')]).toEqual([undefined, { url: 'hero.png' }, { url: 'forest.png' }])
  unloadAssets(engine, 'level2')
  expect(unloaded()).toEqual(['hero.png', 'forest.png', 'cave.png'])
  expect(get('hero')).toBeUndefined()
})

it('frees a file that was unloaded while it was loading, unless it is wanted again', async () => {
  const left = getError(loadAssets(engine, { cave: 'cave.png', hero: 'hero.png' }, { group: 'level2' }))
  unloadAssets(engine, 'level2')
  const kept = loadAssets(engine, { hero: 'hero.png' }, { group: 'level2' })
  finish('cave.png')
  finish('hero.png')
  expect((await left).message).toContain('unloaded before the end')
  expect((await kept).hero).toBe(get('hero'))
  expect(pictures.load).toHaveBeenCalledTimes(2)
  expect(unloaded()).toEqual(['cave.png'])
})

it('frees everything when it is uninstalled or when the engine is destroyed, also what comes later', async () => {
  const ready = loadAssets(engine, { hero: 'hero.png' }, { group: 'level1' })
  finish('hero.png')
  await ready
  const late = getError(loadAssets(engine, { cave: 'cave.png' }))
  engine.uninstall('assets')
  expect(unloaded()).toEqual(['hero.png'])
  expect(engine.context.assets).toBeUndefined()
  await expect(loadAssets(engine, {})).rejects.toThrow('assetsPlugin')

  engine.use(assetsPlugin({ loaders: [pictures] }))
  finish('cave.png')
  await late
  expect(unloaded()).toEqual(['hero.png', 'cave.png'])
  expect(get('cave')).toBeUndefined()

  const last = loadAssets(engine, { cave: 'cave.png' })
  finish('cave.png')
  await last
  engine.destroy()
  expect(unloaded()).toEqual(['hero.png', 'cave.png', 'cave.png'])
})

it('does not take nothing for an asset', async () => {
  const loader: AssetLoader = { extensions: [], load: async () => null }
  expect((await getError(loadAssets(engine, { photo: { src: 'photo', loader } }))).message).toContain('gave nothing')
})

it('goes on when a loader fails to unload', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  pictures.unload.mockImplementationOnce(() => {
    throw new Error('busy')
  })
  const loading = loadAssets(engine, { a: 'a.png', b: 'b.png' })
  finish('a.png')
  finish('b.png')
  await loading
  unloadAssets(engine)
  expect(unloaded()).toEqual(['a.png', 'b.png'])
  expect(error).toHaveBeenCalledOnce()
})
