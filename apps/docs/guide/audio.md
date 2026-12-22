---
description: Sounds, music and volume, a sound at a place in the world, the first click that browsers ask for
---

# Audio

`@ineka/howler` plays sounds and music with [howler](https://howlerjs.com). You can play a sound on its own, or attach it to a node that moves.

<Example name="audio-effects" keys="Click the game, then press Left, Down or Right several times" touch="ArrowLeft ArrowDown ArrowRight" />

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

If you hear nothing, look at the console. A name that is not loaded gives one warning: `The sound "click" is not loaded: load it first with loadAssets, from @ineka/assets`.

## Play a sound

```ts
playSound(engine, 'explosion', { volume: 0.8, rate: 0.9 + Math.random() * 0.2 })
```

`rate` changes the speed and the pitch. A step or a shot that you hear 100 times a minute gets boring: give it a different `rate` each time, as in the game above.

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
import { Audio, isPlaying, pause, play, resume, stop } from '@ineka/howler'

const car = createNode(engine, [
  Transform({ x: 100 }),
  Audio({ asset: 'motor', loop: true }),
])

play(engine, car, { fade: 0.5 })
pause(engine, car)
resume(engine, car)
stop(engine, car)
```

With `autoplay: true`, it starts as soon as the node exists and the sound is loaded.

Change the volume, the rate or the loop while it plays, and the sound follows:

```ts
const audio = engine.get(Audio)
audio.data.rate[car] = 0.5 + speed / maxSpeed
```

If you call `play` on a node that already plays, a short sound goes on to its end under the new one. A sound that loops starts again.

The trait holds plain values, so a scene file can save it. For a file that a single node uses, `sound('motor.mp3', { loop: true })` makes the trait and loads the file with it, without `@ineka/assets`. A scene file does not keep that one.

::: warning The sound of a node stops with it
This is what you want for the motor of a car. An explosion must outlive its enemy, so play it without the node, at the place where the node was:

```ts
const { worldX, worldY } = engine.get(Transform).data
playSound(engine, 'explosion', { at: { x: worldX[enemy], y: worldY[enemy] } })
destroyNode(engine, enemy)
```
:::

## Change the music

`playMusic` plays a sound in a loop, in place of the current music. One fades out while the other fades in:

<Example name="audio-music" keys="Click the game to hear it. Space goes to the other place, M mutes" touch="Space KeyM" />

```ts
import { playMusic, stopMusic } from '@ineka/howler'

playMusic(engine, 'forest')
playMusic(engine, 'cave', { fade: 3 }) // In three seconds. The default is one.
stopMusic(engine)
```

If you ask for the music that already plays, it goes on. Each level can ask for its own music, and two levels with the same one have no cut between them.

`soundLoader` decodes a sound in memory. For a music of several minutes, give `playMusic` a `Howl` that reads the file while it plays:

```ts
import { Howl } from 'howler'

playMusic(engine, new Howl({ src: 'long.mp3', html5: true }))
```

Keep this `Howl` in a variable if several levels ask for it: a new one is another music.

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

## Place a sound in the world

Give a `range` to a node, and its sound follows its position. It gets quieter with the distance, down to silence at the end of the range, and comes from the left or from the right.

<Example name="audio-radio" region="radio" keys="Click the game, then walk around the radio with the arrows. Best with headphones" touch="ArrowLeft ArrowUp ArrowDown ArrowRight" />

`range` is in world units. `playSound` can do the same with `at`, and its range is `1000` if you do not give one:

```ts
playSound(engine, 'explosion', { at: { x: 200, y: 80 }, range: 1500 })
```

The player listens from the center of the view, which is right for a camera that follows the character. If your camera stays still, listen from a node with `setListener(engine, player)`, as this game does.

The effect on the left and right does not work with `html5: true`. For something else, such as the 3D sound of howler, place the sounds yourself:

```ts
engine.use(howlerPlugin({
  syncSpatial: (nodeId, howl, soundId) => {
    if (soundId !== -1)
      howl.pos(transform.data.worldX[nodeId] / 100, 0, 0, soundId)
  },
}))
```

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
