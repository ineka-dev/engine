# Assets

A game has to load its images, sounds and levels before it can show them. `@ineka/assets` loads files of any kind, gives them by **name**, and frees them when a level is over.

```bash
npm install @ineka/assets
```

---

## 1. Loading Files

Install the plugin with the loaders of the packages you use, then choose a name for each file:

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { howlerPlugin, soundLoader } from '@ineka/howler'
import { pixiPlugin, textureLoader } from '@ineka/pixi'

engine.use(pixiPlugin({ app }))
engine.use(howlerPlugin())
engine.use(assetsPlugin({
  loaders: [textureLoader, soundLoader],
  basePath: '/assets', // Where the files are.
}))

await loadAssets(engine, {
  hero: 'hero.png',
  jump: 'jump.mp3',
  level: 'levels/1.json',
})

engine.run()
```

The extension of a file decides which loader reads it. JSON and text files need no loader: the plugin reads them itself. A spritesheet is a JSON file too, so name its loader: `{ src: 'hero.json', loader: spritesheetLoader }`, from `@ineka/pixi`.

Everything loads at the same time. A file is downloaded **once**, even when you ask for it again, under another name, or while it is still loading.

### Several formats

Give a list to try one file after the other. Put the best format first:

```ts
await loadAssets(engine, { theme: ['theme.webm', 'theme.mp3'] })
```

### A URL without an extension

Name the loader yourself:

```ts
import { jsonLoader, loadAssets } from '@ineka/assets'

await loadAssets(engine, {
  daily: { src: '/api/levels/today', loader: jsonLoader },
})
```

---

## 2. Using Them

Other packages find assets by name. This is why a trait can hold a name in place of a texture or a sound, and be saved in a scene file:

```ts
import { Audio, playSound } from '@ineka/howler'

playSound(engine, 'jump')
createNode(engine, [Audio({ asset: 'jump' })])
```

In your own code, use `getAsset`:

```ts
import { getAsset } from '@ineka/assets'

interface Level { width: number, height: number }

const level = getAsset<Level>(engine, 'level')
```

`getAsset` throws when the asset is not loaded. To only check, use `engine.context.assets?.get('level')`, which gives `undefined`.

`loadAssets` also gives what it has loaded:

```ts
const { level } = await loadAssets(engine, { level: 'levels/1.json' })
```

---

## 3. A Loading Bar

```ts
await loadAssets(engine, files, {
  onProgress: (done, total) => {
    bar.style.width = `${100 * done / total}%`
  },
})
```

It counts files, not bytes. Files that fail count too, so the bar always gets to the end.

---

## 4. Levels

Put the files of a level in a **group**, and unload the group when the level is over. The game can go on while the next one loads:

```ts
await loadAssets(engine, { hero: 'hero.png', forest: 'forest.png' }, { group: 'level1' })

// Later, while level 1 is still being played:
await loadAssets(engine, { hero: 'hero.png', cave: 'cave.png' }, { group: 'level2' })

// Remove the nodes of level 1 first: they use its files.
destroyNode(engine, level1)
unloadAssets(engine, 'level1')
```

`hero` is in both groups, so it stays. `forest` is only in the first one, so it is freed. There is nothing to count: a file stays as long as one group has it, however many times it was loaded.

Files loaded without a group are in a group of their own, which `unloadAssets(engine)` unloads. It is a good place for what the whole game needs.

A name can only mean one file at a time. If two levels both have a `background`, call them `forestBackground` and `caveBackground`, or unload the first level before you load the second.

---

## 5. When Files Fail

One missing file does not stop the others. `loadAssets` waits for all of them, then fails with one `AssetLoadError` that tells everything:

```
Could not load 2 assets:
- hero (/assets/hero.png): the server answered 404 Not Found
- theme (/assets/theme.xyz): no loader for the extension .xyz, add one to assetsPlugin({ loaders }) or name it with { src, loader }
```

The files that did load can be used. Call `loadAssets` again with the same files: only the ones that failed are downloaded again.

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

It also fails when the group is unloaded, or the engine destroyed, before the end. The code after `await` does not run for a level that the player has already left, and the files are freed when they arrive.

---

## 6. Your Own Loader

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

Your loaders come before the ones for JSON and text, so they can replace them.
