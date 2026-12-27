---
description: Load images, sounds and levels by name, show the progress, free a level, handle errors
---

# Assets

`@ineka/assets` loads your files and gives them to you by name. It frees them when a level is over.

```bash
npm install @ineka/assets
```

Install the plugin with the loaders of the packages you use, then choose a name for each file:

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { howlerPlugin, soundLoader } from '@ineka/howler'
import { pixiPlugin, textureLoader } from '@ineka/pixi'

engine.use(pixiPlugin({ app }))
engine.use(howlerPlugin())
engine.use(assetsPlugin({
  loaders: [textureLoader, soundLoader],
  basePath: import.meta.env.BASE_URL,
}))

await loadAssets(engine, {
  hero: 'hero.png',
  jump: 'jump.mp3',
  level: 'levels/1.json',
})

engine.run()
```

With Vite, put your files in the `public` folder. `basePath` lets your game find them in a subfolder too, as on GitHub Pages.

The files load at the same time. If you ask for one twice, it is downloaded once.

## Choose a loader

The extension of the file decides which loader reads it:

| File | Loader |
| --- | --- |
| `.json`, `.txt`, `.csv`, `.md`, `.xml` and shaders | Built in |
| `.png`, `.jpg`, `.webp`, `.avif`, `.svg` | `textureLoader` from [`@ineka/pixi`](./rendering#load-textures) |
| `.mp3`, `.ogg`, `.wav`, `.webm` and other sounds | `soundLoader` from [`@ineka/howler`](./audio) |
| `.glb`, `.gltf` | `gltfLoader` from [`@ineka/three`](./three#put-a-model-on-a-node), which has its own `textureLoader` too |
| The JSON of a spritesheet | `spritesheetLoader` from `@ineka/pixi`, by hand |

For a spritesheet, or a URL without an extension, name the loader yourself:

```ts
import { jsonLoader, loadAssets } from '@ineka/assets'
import { spritesheetLoader } from '@ineka/pixi'

await loadAssets(engine, {
  heroSheet: { src: 'hero.json', loader: spritesheetLoader },
  daily: { src: '/api/levels/today', loader: jsonLoader },
})
```

Give a list to try one file after the other: `{ theme: ['theme.webm', 'theme.mp3'] }`.

## Use what you have loaded

The other packages find assets by name:

```ts
playSound(engine, 'jump')
createNode(engine, [Sprite({ texture: 'hero' }), Audio({ asset: 'jump' })])
```

In your own code, use `getAsset`, or what `loadAssets` returns:

```ts
import { getAsset } from '@ineka/assets'

interface Level { width: number, height: number }

const level = getAsset<Level>(engine, 'level')
```

`getAsset` throws when the asset is not loaded. For a file that can still be loading, `findAsset(engine, 'level')` gives `undefined`.

## Show a loading bar

```ts
await loadAssets(engine, files, {
  onProgress: (done, total) => {
    bar.style.width = `${100 * done / total}%`
  },
})
```

It counts files, not bytes. To draw the bar with nodes, call `engine.run()` before you load.

## Change level

Put the files of a level in a **group**, and unload the group when the level is over:

```ts
const LEVELS = [
  { hero: 'hero.png', forest: 'forest.png', wolf: 'wolf.png' },
  { hero: 'hero.png', cave: 'cave.png', bat: 'bat.png' },
]

async function goTo(engine: Engine, next: number): Promise<void> {
  await loadAssets(engine, LEVELS[next], { group: `level${next}` })
  unloadAssets(engine, `level${1 - next}`)
}
```

`hero` is in both groups, so it stays in memory. Load the next level first, as here, or `hero` is freed and loaded again. Destroy the nodes of a level before you unload its files.

Load what the whole game needs without a group.

::: warning The asset name is already used
A name is for one file. If two levels both have a `background`, call them `forestBackground` and `caveBackground`.
:::

## Handle files that fail

One missing file does not stop the others. `loadAssets` waits for all of them, then throws one `AssetLoadError` with the list:

```
Could not load 2 assets:
- hero (/assets/hero.png): the server answered 404 Not Found
- theme (/assets/theme.xyz): no loader for the extension .xyz, add one to assetsPlugin({ loaders })…
```

Call `loadAssets` again with the same files, and it downloads the missing ones:

```ts
import { AssetLoadError, loadAssets } from '@ineka/assets'

async function loadLevel(): Promise<void> {
  try {
    await loadAssets(engine, files, { group: 'level1' })
  }
  catch (error) {
    if (!(error instanceof AssetLoadError))
      throw error
    const names = error.failures.map(({ name }) => name).join(', ')
    if (confirm(`Could not load ${names}. Try again?`))
      await loadLevel()
  }
}
```

If you unload a group while it loads, its `loadAssets` throws too, so the code after its `await` does not run.

## Write your own loader

```ts
import type { AssetLoader } from '@ineka/engine'

const fontLoader: AssetLoader<FontFace> = {
  extensions: ['woff2', 'ttf'],
  async load(url) {
    const font = await new FontFace('Game', `url("${url}")`).load()
    document.fonts.add(font)
    return font
  },
  // Optional: called when no group needs the file any more.
  unload: font => document.fonts.delete(font),
}

engine.use(assetsPlugin({ loaders: [fontLoader] }))
```

A `Text` with `font: 'Game'` can now use it.

A loader also types your files: with `{ src: 'levels/1.json', loader: levelLoader }`, where `levelLoader` is an `AssetLoader<Level>`, `loadAssets` returns a `Level`. Check the content in its `load`, and an error there joins the `AssetLoadError`.
