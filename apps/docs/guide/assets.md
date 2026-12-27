---
description: Load images, sounds and levels by name, show the progress, free a level, handle errors
---

# Assets

A game has to download its images, sounds and levels before it can use them. `@ineka/assets` loads these files and gives them to you by **name**. It frees them when a level is over.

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
engine.use(assetsPlugin({ loaders: [textureLoader, soundLoader] }))

await loadAssets(engine, {
  hero: 'hero.png',
  jump: 'jump.mp3',
  level: 'levels/1.json',
})

engine.run()
```

The files load at the same time, and `await` waits for the last one. If you ask for the same file twice, it is downloaded **once**.

## Say where the files are

With Vite, put your files in the `public` folder and give its address to the plugin:

```ts
engine.use(assetsPlugin({
  loaders: [textureLoader, soundLoader],
  basePath: import.meta.env.BASE_URL,
}))
```

Your game then finds them in a subfolder too, as on GitHub Pages. `basePath` is not added to a complete URL, or to a path that starts with `/`.

## Choose a loader

A loader turns a file into something that your game can use, such as a texture or a sound. The extension of the file decides which one reads it.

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

Give a list to try one file after the other, with the best format first: `{ theme: ['theme.webm', 'theme.mp3'] }`.

## Use what you have loaded

The other packages find assets by name. A trait then holds a name in place of a texture or a sound, and you can save it in a scene file:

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

`getAsset` throws when the asset is not loaded, and lists the ones that are. For a file that can still be loading, use `findAsset(engine, 'level')`. It gives `undefined` until the file is there.

## Show a loading bar

`onProgress` is called at the start, then after each file:

```ts
await loadAssets(engine, files, {
  onProgress: (done, total) => {
    bar.style.width = `${100 * done / total}%`
  },
})
```

It counts files, not bytes. Files that fail count too, so the bar gets to the end. To draw the bar with nodes, call `engine.run()` before you load, or nothing is drawn.

## Change level

Put the files of a level in a **group**, and unload the group when the level is over. The game goes on while the next level loads:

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

`hero` is in both groups, so it stays in memory. `forest` and `wolf` belong to the first one, so `unloadAssets` frees them. Destroy the nodes of a level before you unload its files, because they use them.

Files that you load without a group go in one of their own, which `unloadAssets(engine)` unloads. Put there what the whole game needs.

::: details When a file is freed, and what happens if it is still loading
A name keeps the set of the groups that need it, and a file the set of its names. When the last group leaves a name, the name is forgotten. When the last name leaves a file, the `unload` of its loader is called. These are sets, and not counters: loading a group twice changes nothing, and one `unloadAssets` is enough.

`goTo` loads the next level first, so `hero` always has a group. The other order would free it and load it again.

| The player leaves while a file loads | The engine |
| --- | --- |
| Nobody else needs it | Lets the download end, then frees the file |
| The next level needs it too | Keeps the download that is under way |

In both cases, the `loadAssets` of the level that was left fails with `it was unloaded before the end`, so the code after its `await` does not run.

Two names share a file only with the same URLs, in the same order, and the same loader. Source: [`AssetStore.ts`](https://github.com/ineka-dev/engine/blob/main/packages/assets/src/AssetStore.ts).
:::

::: warning The asset name is already used
A name is for one file. If two levels both have a `background`, the second `loadAssets` fails. Call them `forestBackground` and `caveBackground`, or unload the first level before you load the second.
:::

## Handle files that fail

One missing file does not stop the others. `loadAssets` waits for all of them, then fails with one `AssetLoadError` that lists the problems:

```
Could not load 2 assets:
- hero (/assets/hero.png): the server answered 404 Not Found
- theme (/assets/theme.xyz): no loader for the extension .xyz, add one to assetsPlugin({ loaders })…
```

You can use the files that did load. Call `loadAssets` again with the same list, and it downloads the missing ones:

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

## Write your own loader

A loader is an object with the extensions it reads and a function:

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

A `Text` with `font: 'Game'` can now use it. Your loaders come before the ones for JSON and text, so they can replace them.

A loader also gives a type to your files. With `{ src: 'levels/1.json', loader: levelLoader }`, where `levelLoader` is an `AssetLoader<Level>`, `loadAssets` returns a `Level` and not an `any`. Check the content in its `load`: an error there is part of the `AssetLoadError`.
