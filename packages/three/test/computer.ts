import type { AdaptiveScale } from '../src/adaptive-scale'

/** Milliseconds, or how they change with the seconds that have passed. */
type Cost = number | ((seconds: number) => number)

export interface Computer {
  /** The work of the graphics card that does not depend on the pixels, and what all the pixels add to it at the full size. */
  fixed?: Cost
  pixels?: Cost
  /** The work of the systems. */
  script?: Cost
  /** How many frames the screen shows per second. */
  screen?: number
  /** Whether the browser tells how long the card works. */
  tells?: boolean
  /** Whether the card slows down when it has little to do, to 40 % of its speed at the lowest. */
  saves?: boolean
}

export interface Run {
  /** Each new scale, with the second when it came. */
  changes: [seconds: number, scale: number][]
  /** The average number of frames per second between two moments. */
  framerate: (from: number, to: number) => number
  /** The part of the frames that came later than 60 per second allow. */
  late: (from: number, to: number) => number
}

const at = (cost: Cost, seconds: number): number => typeof cost === 'number' ? cost : cost(seconds)

/** Plays a game on a computer that does not exist, always in the same way. */
export function play(scale: AdaptiveScale, seconds: number, { fixed = 4, pixels = 6, script = 3, screen = 60, tells = true, saves = true }: Computer): Run {
  const tick = 1000 / screen
  const changes: Run['changes'] = []
  const frames: { time: number, interval: number }[] = []
  /** What the card tells a few frames later. */
  const results: { ready: number, time: number }[] = []
  let seed = 1
  const noise = (): number => {
    seed = seed * 16807 % 2147483647
    return 0.95 + 0.1 * seed / 2147483647
  }
  let speed = 1
  let cardFree = 0
  let scriptFree = 0
  let last = 0

  for (let i = 1; i * tick < seconds * 1000; i++) {
    const now = i * tick
    // The browser lets one frame wait for the card, and no more.
    if (scriptFree > now || cardFree > now + tick)
      continue
    const interval = now - last
    last = now
    frames.push({ time: now, interval })

    while (results.length > 0 && results[0].ready + tick * 2 <= now)
      scale.addGraphicsTime(results.shift()!.time)
    if (scale.addFrame(interval * (0.99 + noise() / 100)))
      changes.push([Math.round(now / 100) / 10, Math.round(scale.scale * 100) / 100])

    const time = now / 1000
    scriptFree = now + at(script, time) * noise()
    const work = (at(fixed, time) + at(pixels, time) * scale.scale ** 2) * noise()
    const wanted = saves ? Math.min(1, Math.max(0.4, work / (0.6 * interval))) : 1
    // It gets faster at once, and slower little by little.
    speed += (wanted - speed) * (wanted > speed ? 0.3 : 0.05)
    cardFree = Math.max(cardFree, scriptFree) + work / speed
    if (tells)
      results.push({ ready: cardFree, time: work / speed })
  }
  const between = (from: number, to: number): typeof frames => frames.filter(({ time }) => time > from * 1000 && time <= to * 1000)
  return {
    changes,
    framerate: (from, to) => Math.round(between(from, to).length / (to - from) * 10) / 10,
    late: (from, to) => Math.round(between(from, to).filter(({ interval }) => interval > 18.5).length / between(from, to).length * 1000) / 1000,
  }
}
