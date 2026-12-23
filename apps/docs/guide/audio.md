---
description: Sounds, music and volume, a sound at a place in the world, the first click that browsers ask for
---

# Audio

`@ineka/howler` plays sounds and music with [howler](https://howlerjs.com). You can play a sound on its own, or attach it to a node that moves.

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

If you hear nothing, look at the console: a name that is not loaded gives a warning.

## Play a sound

```ts
playSound(engine, 'explosion', { volume: 0.8, rate: 0.9 + Math.random() * 0.2 })
```

`rate` changes the speed and the pitch. For a sound that the player hears often, such as a step or a shot, give a different `rate` each time, as the example does.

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

The `Audio` trait gives a sound to a node, such as the motor of a car:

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

`pause` and `resume` work the same way. With `autoplay: true`, the sound starts as soon as the node exists and the file is loaded.

If you call `play` on a node that already plays, a short sound goes on to its end under the new one. A sound that loops starts again.

::: warning The sound of a node stops with it
An explosion must outlive its enemy, so play it without the node, at the place where the node was:

```ts
const { worldX, worldY } = engine.get(Transform).data
playSound(engine, 'explosion', { at: { x: worldX[enemy], y: worldY[enemy] } })
destroyNode(engine, enemy)
```
:::

## Change the music

`playMusic` plays a sound in a loop, in place of the current music. One fades out while the other fades in:

```ts
import { playMusic, stopMusic } from '@ineka/howler'

playMusic(engine, 'forest')
playMusic(engine, 'cave', { fade: 3 }) // In three seconds. The default is one.
stopMusic(engine)
```

If you ask for the music that already plays, it goes on. Two levels with the same music have no cut between them.

`soundLoader` decodes a sound in memory. For a music of several minutes, give `playMusic` a `Howl` that reads the file while it plays:

```ts
import { Howl } from 'howler'

const theme = new Howl({ src: 'long.mp3', html5: true })
playMusic(engine, theme)
```

Keep this `Howl` in a variable if several levels ask for it: a new one is another music.

::: details How much memory a sound takes
The browser decodes a sound into 4 bytes for each sample of each channel, at the rate of the sound card. In stereo at 48,000 samples per second, that is 384 kB for each second:

| Sound | Decoded |
| --- | --- |
| A step of 0.3 s, mono | 58 kB |
| A jingle of 5 s, stereo | 1.9 MB |
| A music of 3 minutes, stereo | 69 MB |

In exchange, it starts at once and its loop has no gap. With `html5: true`, the browser reads the file bit by bit and keeps little of it. It starts later, may leave a short silence where it loops, and has no left and right. Take it for long music, and keep effects in memory, in mono when you can. [`unloadAssets`](./assets#change-level) frees the decoded sounds of a level.
:::

## Set the volume

There is one main volume, and one for each group of sounds. Sounds are in `effects` and the music in `music`:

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

The engine does not remember these volumes for the next visit. [Save the progress](./saving) shows how to keep them.

::: details What decides how loud a sound is
Several volumes are multiplied, each of them from 0 to 1:

```
sound × group × main × fade × distance
```

With a `Howl` of your own, its volume is one more factor. A mute counts as 0, and the sound goes on in silence.

The `howler` system computes this at the end of each frame, and only tells howler what has changed. `setVolume`, `setMuted` and a pause apply at once, because a tab in the background has no next frame.

Fades use real time, so a music fades at the same speed in slow motion. They are straight lines: in the middle of a crossfade, each music is at half of its volume, and the total is about 3 dB lower than at the ends.

The number of sounds has no limit, and they are added together. Fifty explosions in one frame are louder than what the sound card accepts, and you hear a crackle. Keep the sounds that `playSound` returns, and start a new one only while fewer than six or so have `isEnded` at `false`.

Source: [`Voice.ts`](https://github.com/ineka-dev/engine/blob/main/packages/howler/src/Voice.ts).
:::

## Place a sound in the world

Give a `range` to a node, and its sound follows its position. It gets quieter with the distance, down to silence at the end of the range, and comes from the left or from the right:

```ts
const radio = createNode(engine, [
  Transform({ x: 320, y: 180 }),
  Audio({ asset: 'song', loop: true, autoplay: true, range: 280 }),
])
```

`range` is in world units. `playSound` can do the same with `at`, and its range is `1000` if you do not give one:

```ts
playSound(engine, 'explosion', { at: { x: 200, y: 80 }, range: 1500 })
```

The player listens from the center of the view, which is right for a camera that follows the character. If your camera stays still, listen from a node with `setListener(engine, player)`.

The effect on the left and right does not work with `html5: true`. To place the sounds yourself, for example with the 3D sound of howler, give `syncSpatial` to `howlerPlugin`.

## Pause the game

`engine.pause()` pauses the sounds and the music, and `engine.resume()` starts them again from where they were.

A sound that you play **during** the pause is heard, such as the clicks in a menu. For something that goes on through the pause, use `ignorePause`:

```ts
playMusic(engine, 'menu', { ignorePause: true })
```

Browsers stop drawing a page that is hidden, but its sounds go on. To pause the game when the player goes to another tab:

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

`wasPaused` keeps a game that was already in its pause menu on that menu.

## Wait for the first click

Browsers play no sound until the player has clicked, touched the screen or pressed a key. Howler waits for that moment, then starts what you have asked for.

This works well for music. But the effects that you played before the click are then heard **at the same time**. To avoid it, start the game with a button:

```ts
button.addEventListener('click', () => {
  playMusic(engine, 'forest')
  engine.run()
}, { once: true })
```

A `Howl` with `html5: true` does not wait: it fails if you play it before the first click. Play it after.
