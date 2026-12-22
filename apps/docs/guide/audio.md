# Audio

`@ineka/howler` plays sounds and music with [howler](https://howlerjs.com). A sound can belong to a node, or be played on its own.

```bash
npm install @ineka/howler @ineka/assets howler
```

---

## 1. Playing a Sound

Load the sounds by name with [`@ineka/assets`](./assets), then play them:

```ts
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { howlerPlugin, playSound, soundLoader } from '@ineka/howler'

engine.use(howlerPlugin())
engine.use(assetsPlugin({ loaders: [soundLoader] }))
await loadAssets(engine, { click: 'click.mp3', explosion: ['explosion.webm', 'explosion.mp3'] })

playSound(engine, 'click')
playSound(engine, 'explosion', { volume: 0.8, rate: 0.9 + Math.random() * 0.2 })
```

A slightly different `rate` each time makes a sound that comes often less boring.

`playSound` gives an object to change the sound while it plays, or `null` when there is nothing to play:

```ts
const alarm = playSound(engine, 'alarm', { loop: true })

if (alarm)
  alarm.volume = 0.5
alarm?.stop({ fade: 1 }) // In one second.
```

---

## 2. The Sound of a Node

The `Audio` trait gives a sound to a node:

```ts
import { Audio, isPlaying, pause, play, resume, stop } from '@ineka/howler'

const car = createNode(engine, [
  Transform({ x: 100 }),
  Audio({ asset: 'engine', loop: true }),
])

play(engine, car, { fade: 0.5 })
pause(engine, car)
resume(engine, car)
stop(engine, car)
```

With `autoplay: true`, it plays by itself as soon as the node exists and the sound is loaded.

Change the volume, the speed or the loop at any time. The sound that is playing follows:

```ts
const audio = engine.get(Audio)
audio.data.rate[car] = 0.5 + speed / maxSpeed
```

The trait only holds plain values, so a scene file can save it. For a file that a single node uses, `sound('engine.mp3', { loop: true })` makes the trait and loads the file with it, without `@ineka/assets`.

### Playing it again

When you call `play` on a node that already plays, a short sound goes on to its end under the new one. A sound that loops starts again.

### When the node is destroyed

**The sound of a node stops with it.** An engine must not go on after the car is gone.

For an explosion it is the opposite: the node is gone, but the sound must go to its end. Play it without the node, where the node was:

```ts
playSound(engine, 'explosion', { at: { x: transform.data.worldX[enemy], y: transform.data.worldY[enemy] } })
destroyNode(engine, enemy)
```

---

## 3. Music

`playMusic` plays a sound in a loop, in place of the current music. One fades out while the other fades in:

```ts
import { playMusic, stopMusic } from '@ineka/howler'

playMusic(engine, 'forest')
playMusic(engine, 'cave', { fade: 3 }) // In three seconds. The default is one.
stopMusic(engine)
```

Asking for the music that is already playing does nothing, so each level can simply ask for its own.

A sound loaded with `soundLoader` is decoded in memory. For a very long music, give `playMusic` a `Howl` that reads the file while it plays:

```ts
import { Howl } from 'howler'

playMusic(engine, new Howl({ src: 'long.mp3', html5: true }))
```

---

## 4. Volume

There is one main volume, and one for each group of sounds. Sounds are in `effects` and the music in `music`:

```ts
import { isMuted, setMuted, setVolume } from '@ineka/howler'

setVolume(engine, 0.8) // Everything.
setVolume(engine, 0.5, 'music')
setMuted(engine, !isMuted(engine))
```

Make your own groups by giving them a name:

```ts
playSound(engine, 'hello', { group: 'voices' })
setVolume(engine, 1, 'voices')
```

---

## 5. Where a Sound Comes From

Give a `range` to a node, and its sound follows its position. It gets quieter with the distance, until nobody hears it out of the range, and it comes from the left or from the right:

```ts
createNode(engine, [
  Transform({ x: 800, y: 300 }),
  Audio({ asset: 'waterfall', loop: true, autoplay: true, range: 600 }),
])

playSound(engine, 'explosion', { at: { x: 200, y: 80 }, range: 1500 })
```

The player listens from the center of the view. In a game where the camera is not on the character, listen from a node:

```ts
import { setListener } from '@ineka/howler'

setListener(engine, player)
```

The effect on the left and right does not work with `html5: true`. For something else, such as the 3D sound of howler, place the sounds yourself:

```ts
engine.use(howlerPlugin({
  syncSpatial: (nodeId, howl, soundId) => {
    if (soundId !== -1)
      howl.pos(transform.data.worldX[nodeId] / 100, 0, 0, soundId)
  },
}))
```

---

## 6. Pausing the Game

`engine.pause()` pauses the sounds and the music, and `engine.resume()` starts them again from where they were.

What you play **during** the pause is heard, such as the clicks in a menu. For something that must go on through the pause, use `ignorePause`:

```ts
playMusic(engine, 'menu', { ignorePause: true })
```

Browsers stop drawing a page that is hidden, but not its sounds. To pause the game when the player goes to another tab:

```ts
document.addEventListener('visibilitychange', () => {
  if (document.hidden)
    engine.pause()
  else
    engine.resume()
})
```

---

## 7. The First Click

Browsers play no sound until the player has clicked, touched the screen or pressed a key. Howler takes care of it: it waits for that moment, and then starts what you have asked for.

This is what you want for music. But all the effects played before the click are then heard **at the same time**. The simple solution is to start the game with a button:

```ts
button.addEventListener('click', () => {
  playMusic(engine, 'forest')
  engine.run()
}, { once: true })
```

A `Howl` with `html5: true` does not wait: it fails when it is played before the first click. Play it after.
