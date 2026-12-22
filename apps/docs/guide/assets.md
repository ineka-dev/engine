---
description: Load images, sounds and levels by name, show the progress, free a level, handle errors
---

# Assets

`@ineka/assets` loads the images, sounds and levels of your game, and gives them to you by **name**. It frees them when a level is over.

<Example name="assets-loading" region="load" keys="Restart to load the 12 files again" />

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

The files load at the same time. If you ask for the same file twice, under two names or while it is still loading, it is downloaded **once**.

## Say where the files are

With Vite, put your files in the `public` folder and give its address to the plugin:

```ts
engine.use(assetsPlugin({
  loaders: [textureLoader, soundLoader],
  basePath: import.meta.env.BASE_URL,
}))
```

Your game then finds them in a subfolder too, as on GitHub Pages. `basePath` can also be a folder such as `/assets`. It is not added to a complete URL, or to a path that starts with `/`.

## Choose a loader

The extension of a file decides which loader reads it.

| File | Loader |
| --- | --- |
| `.json`, `.txt`, `.csv`, `.md`, `.xml` and shaders | Built in |
| `.png`, `.jpg`, `.webp`, `.avif`, `.svg` | `textureLoader` from [`@ineka/pixi`](./rendering#load-textures) |
| `.mp3`, `.ogg`, `.wav`, `.webm` and other sounds | `soundLoader` from [`@ineka/howler`](./audio) |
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

Give a list to try one file after the other. Put the best format first:

```ts
await loadAssets(engine, { theme: ['theme.webm', 'theme.mp3'] })
```

## Use what you have loaded

The other packages find assets by name. A trait can then hold a name in place of a texture or a sound, and you can save it in a scene file:

```ts
import { Audio, playSound } from '@ineka/howler'
import { Sprite } from '@ineka/pixi'

playSound(engine, 'jump')
createNode(engine, [Sprite({ texture: 'hero' }), Audio({ asset: 'jump' })])
```

In your own code, use `getAsset`:

```ts
import { getAsset } from '@ineka/assets'

interface Level { width: number, height: number }

const level = getAsset<Level>(engine, 'level')
```

`getAsset` throws when the asset is not loaded, and lists the ones that are. To check without an error, use `engine.context.assets?.get('level')`, which gives `undefined`.

`loadAssets` also gives what it has loaded:

```ts
const { level } = await loadAssets(engine, { level: 'levels/1.json' })
```

## Show a loading bar

`onProgress` is called at the start, then after each file:

```ts
await loadAssets(engine, files, {
  onProgress: (done, total) => {
    bar.style.width = `${100 * done / total}%`
  },
})
```

It counts files, not bytes. Files that fail count too, so the bar gets to the end.

You can draw the bar with nodes, as in the game at the top of this page. Call `engine.run()` before you load, or nothing is drawn.

## Change level

Put the files of a level in a **group**, and unload the group when the level is over. The game goes on while the next level loads.

<Example name="assets-groups" region="levels" keys="Space goes to the other level. Both need the hero, so it stays" touch="Space" />

`hero` is in both groups, so it stays in memory. `forest` and `wolf` belong to the first one, so `unloadAssets` frees them. You have nothing to count: a file stays as long as one group has it, however many times you loaded it.

Destroy the nodes of a level before you unload its files, because they use them:

```ts
destroyNode(engine, level1)
unloadAssets(engine, 'level1')
```

Files that you load without a group go in one of their own, which `unloadAssets(engine)` unloads. Put there what the whole game needs.

::: warning One name, one file
If two levels both have a `background`, the second `loadAssets` fails with `The asset name "background" is already used for forest.png: choose another name, or unload it first`. Call them `forestBackground` and `caveBackground`, or unload the first level before you load the second.
:::

## Handle files that fail

One missing file does not stop the others. `loadAssets` waits for all of them, then fails with one `AssetLoadError` that lists the problems:

```
Could not load 2 assets:
- hero (/assets/hero.png): the server answered 404 Not Found
- theme (/assets/theme.xyz): no loader for the extension .xyz, add one to assetsPlugin({ loaders }) or name it with { src, loader }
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

`loadAssets` also fails if you unload the group, or destroy the engine, before the end. The code after `await` does not run for a level that the player has left, and the files are freed when they arrive.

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
