# @ineka/assets

Loads the images, sounds and levels of an [Ineka](https://github.com/ineka-dev/engine) game, by name.

```bash
npm install @ineka/assets
```

```ts
import { assetsPlugin, getAsset, loadAssets } from '@ineka/assets'
import { playSound, soundLoader } from '@ineka/howler'
import { textureLoader } from '@ineka/pixi'

engine.use(assetsPlugin({ loaders: [textureLoader, soundLoader], basePath: '/assets' }))

await loadAssets(engine, {
  hero: 'hero.png',
  jump: ['jump.webm', 'jump.mp3'], // The first one that the browser can read.
  level: 'levels/1.json',
}, {
  onProgress: (done, total) => bar.style.width = `${100 * done / total}%`,
})

playSound(engine, 'jump')
const level = getAsset<Level>(engine, 'level')
```

JSON and text files need no loader. The other packages find the assets by name too.

## Options

`assetsPlugin(options)`:

- `loaders`: what can be loaded, besides JSON and text. A file goes to the first loader that knows its extension.
- `basePath`: where the files are. It is not added to complete URLs, or to paths that start with `/`.

`loadAssets(engine, files, options)`:

- `group`: the group of these files, for `unloadAssets(engine, group)`. A file that is in two groups stays until both are unloaded.
- `onProgress(done, total)`: called at the start, then after each file.

When files fail, the others load, then the promise fails with an `AssetLoadError`. Its `failures` have the name, the URLs and the reason of each. Call `loadAssets` again to retry.

[Read the guide](https://ineka-dev.github.io/engine/guide/assets)
