---
description: Sounds, music and volume, a sound at a place in the world, the first click that browsers ask for
---

# Audio

`@ineka/howler` plays sounds and music with [howler](https://howlerjs.com).

<Example name="sound" keys="Click the game, then press Left, Down or Right" touch="ArrowLeft ArrowDown ArrowRight" code="false" />

```bash
npm install @ineka/howler @ineka/assets howler
```

Load the sounds by name with [`@ineka/assets`](./assets), then play them:

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { howlerPlugin, playSound, soundLoader } from '@ineka/howler'

engine.use(howlerPlugin())
engine.use(assetsPlugin({ loaders: [soundLoader] }))
await loadAssets(engine, {
  click: 'click.mp3',
  explosion: 'explosion.mp3',
})

playSound(engine, 'click')
```

## Play a sound

```ts
playSound(engine, 'explosion', { volume: 0.8, rate: 0.9 + Math.random() * 0.2 })
```

`rate` changes the speed and the pitch. Vary it for a sound that the player hears often, such as a step.

| Option | Default | |
| --- | --- | --- |
| `volume` | `1` | From 0 to 1 |
| `rate` | `1` | `2` is twice as fast and one octave higher |
| `loop` | `false` | |
| `fade` | `0` | Seconds to reach the volume |
| `group` | `'effects'` | See [Set the volume](#set-the-volume) |
| `at`, `range` | | See [Place a sound in the world](#place-a-sound-in-the-world) |
| `ignorePause` | `false` | Goes on while the engine is paused |

`playSound` returns an object to change the sound while it plays, or `null` if there is nothing to play:

```ts
const alarm = playSound(engine, 'alarm', { loop: true })

if (alarm)
  alarm.volume = 0.5
alarm?.stop({ fade: 1 }) // In one second
```

## Give a sound to a node

The `Audio` trait suits a sound that lasts, such as the motor of a car:

```ts
import { Audio, pause, play, resume, stop } from '@ineka/howler'

const car = createNode(engine, [
  Transform({ x: 100 }),
  Audio({ asset: 'motor', loop: true }),
])

play(engine, car, { fade: 0.5 })
engine.get(Audio).data.rate[car] = 0.5 + speed / maxSpeed // While it plays
stop(engine, car)
```

With `autoplay: true`, the sound starts as soon as the node exists and the file is loaded.

::: warning The sound of a node stops with it
An explosion must outlive its enemy. Play it at the place of the node:

```ts
const { worldX, worldY } = engine.get(Transform).data
playSound(engine, 'explosion', { at: { x: worldX[enemy], y: worldY[enemy] } })
destroyNode(engine, enemy)
```
:::

## Change the music

`playMusic` loops a sound in place of the current music. One fades out while the other fades in:

```ts
import { playMusic, stopMusic } from '@ineka/howler'

playMusic(engine, 'forest')
playMusic(engine, 'cave', { fade: 3 }) // In three seconds. The default is one.
stopMusic(engine)
```

If you ask for the music that already plays, it goes on without a cut.

For a music of several minutes, give a `Howl` that reads the file while it plays. Keep it in a variable if several levels use it:

```ts
import { Howl } from 'howler'

const theme = new Howl({ src: 'long.mp3', html5: true })
playMusic(engine, theme)
```

::: details How much memory does a sound take?
The browser decodes a sound into 384 kB per second, in stereo at 48,000 samples per second:

| Sound | Decoded |
| --- | --- |
| A step of 0.3 s, mono | 58 kB |
| A jingle of 5 s, stereo | 1.9 MB |
| A music of 3 minutes, stereo | 69 MB |

With `html5: true`, the browser keeps little of the file. The sound starts later, may leave a short silence where it loops, and has no left and right.
:::

## Set the volume

You have one main volume, and one per group. Sounds are in `effects` and the music in `music`:

```ts
import { isMuted, setMuted, setVolume } from '@ineka/howler'

setVolume(engine, 0.8) // Everything
setVolume(engine, 0.5, 'music')
setMuted(engine, !isMuted(engine))
```

Give a name to make your own group:

```ts
playSound(engine, 'hello', { group: 'voices' })
setVolume(engine, 0.7, 'voices')
```

[Save the progress](./saving) shows how to keep the volumes for the next visit.

::: tip You hear a crackle
Fifty explosions in one frame are louder than what the sound card accepts. Keep the sounds that `playSound` returns, and start a new one while fewer than six have `isEnded` at `false`.
:::

## Place a sound in the world

With a `range`, a sound follows its node. It gets quieter with the distance and comes from the left or the right:

```ts
const radio = createNode(engine, [
  Transform({ x: 320, y: 180 }),
  Audio({ asset: 'song', loop: true, autoplay: true, range: 280 }),
])
```

`playSound` does the same with `at`. Its range is `1000` by default:

```ts
playSound(engine, 'explosion', { at: { x: 200, y: 80 }, range: 1500 })
```

The player listens from the center of the view. If your camera stays still, listen from a node with `setListener(engine, player)`.

## Pause the game

`engine.pause()` pauses the sounds and the music. A sound that you play during the pause is heard, such as the clicks in a menu. For something that goes on through the pause, use `ignorePause`:

```ts
playMusic(engine, 'menu', { ignorePause: true })
```

Sounds go on when the player opens another tab. To pause the game there:

```ts
let wasPaused = false
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    wasPaused = engine.isPaused
    engine.pause()
  }
  else if (!wasPaused) {
    engine.resume()
  }
})
```

## Wait for the first click

Browsers play no sound until the player has clicked, touched the screen or pressed a key. The effects that you play before are then heard at the same time. Start the game with a button:

```ts
button.addEventListener('click', () => {
  playMusic(engine, 'forest')
  engine.run()
}, { once: true })
```

A `Howl` with `html5: true` fails if you play it before the first click.
