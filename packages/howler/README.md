# @ineka/howler

Sounds and music for [Ineka](https://github.com/ineka-dev/engine), played by [howler](https://howlerjs.com).

```bash
npm install @ineka/howler howler
```

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { Audio, howlerPlugin, play, playMusic, playSound, setVolume, soundLoader } from '@ineka/howler'

engine.use(assetsPlugin({ loaders: [soundLoader] }))
engine.use(howlerPlugin())
await loadAssets(engine, { engine: 'engine.mp3', boom: 'boom.mp3', theme: 'theme.mp3' })

// The sound of a node: it follows its position, and stops with it.
const car = createNode(engine, [
  Transform({ x: 300 }),
  Audio({ asset: 'engine', loop: true, range: 600 }),
])
play(engine, car)

// A sound on its own, and the music.
playSound(engine, 'boom', { at: { x: 300, y: 0 }, volume: 0.8 })
playMusic(engine, 'theme')
setVolume(engine, 0.5, 'music')
```

`@ineka/assets` is optional: `sound('engine.mp3')` loads a file for a single node, and `playSound` also takes a `Howl`.

## What it does

- **Nodes**: `Audio`, `play`, `stop`, `pause`, `resume`, `isPlaying`. Volume, speed and loop can change while the sound plays.
- **Sounds without a node**: `playSound`, which gives an object to change or stop it.
- **Music**: `playMusic` and `stopMusic`, with a crossfade.
- **Volume**: `setVolume` and `setMuted`, for everything or for a group such as `music` or `effects`.
- **Position**: `range` makes a sound quieter with the distance, on the left or on the right. `setListener` listens from a node in place of the center of the view.
- **Pause**: sounds pause with the engine, except the ones with `ignorePause`.

## Options

- `howlerPlugin({ syncSpatial })`: a function called on each frame with `(nodeId, howl, soundId)`, to place the sounds yourself with howler.

Browsers play nothing until the player clicks or presses a key. See the [guide](https://ineka-dev.github.io/engine/guide/audio).
