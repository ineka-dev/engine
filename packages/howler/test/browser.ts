import { vi } from 'vitest'

// The parts of a browser that howler needs, so that the tests run with the real howler.
// The clock of the audio follows the fake timers.

class FakeParam {
  constructor(public value: number) {}
  setValueAtTime(value: number): void { this.value = value }
  cancelScheduledValues(): void {}
}

class FakeNode {
  output: FakeNode | null = null
  connect(output: FakeNode): void { this.output = output }
  disconnect(): void { this.output = null }
}

class FakeGain extends FakeNode { gain = new FakeParam(1) }
class FakePanner extends FakeNode { pan = new FakeParam(0) }

/** The sources that can be heard now, whatever started them. */
const playing = new Set<FakeSource>()

interface Heard { volume: number, pan: number, rate: number }

/** How each sound was at the moment it started: the audio can play it before anything else is said. */
export const starts: Heard[] = []

class FakeSource extends FakeNode {
  playbackRate = new FakeParam(1)
  buffer = null
  loop = false
  onended: (() => void) | null = null
  start(): void {
    playing.add(this)
    starts.push(...hear(this))
  }

  stop(): void { playing.delete(this) }
  // Howler does it when the sound has reached its end.
  override disconnect(): void { playing.delete(this) }
}

let isLocked = false
let unlocking: (() => void)[] = []

class FakeAudioContext {
  sampleRate = 44100
  destination = new FakeNode()
  get state(): string { return isLocked ? 'suspended' : 'running' }
  get currentTime(): number { return performance.now() / 1000 }
  createGain(): FakeGain { return new FakeGain() }
  createStereoPanner(): FakePanner { return new FakePanner() }
  createBufferSource(): FakeSource { return new FakeSource() }
  createBuffer(): object { return {} }
  async suspend(): Promise<void> {}
  resume(): Promise<void> {
    return isLocked ? new Promise(resolve => unlocking.push(resolve)) : Promise.resolve()
  }

  async decodeAudioData(data: ArrayBuffer): Promise<{ duration: number }> {
    if (data.byteLength === 0)
      throw new Error('empty')
    return { duration: data.byteLength }
  }
}

/** What howler uses for a `Howl` with `html5: true`. */
class FakeAudio extends EventTarget {
  static all: FakeAudio[] = []
  src = ''
  volume = 1
  muted = false
  playbackRate = 1
  currentTime = 0
  duration = 60
  readyState = 4
  paused = true

  constructor() {
    super()
    FakeAudio.all.push(this)
  }

  canPlayType(type: string): string { return type.includes('caf') ? 'no' : 'probably' }
  load(): void { setTimeout(() => this.dispatchEvent(new Event('canplaythrough')), 1) }
  pause(): void { this.paused = true }
  async play(): Promise<void> {
    if (isLocked)
      throw new Error('The player has not interacted with the page')
    this.paused = false
    // Browsers take a moment to start.
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

/** The volumes of the HTML5 sounds that can be heard. */
export function listenHtml5(): number[] {
  return FakeAudio.all.filter(({ paused, src }) => !paused && src).map(({ volume }) => volume)
}

export function installAudio(options: { isLocked?: boolean } = {}): void {
  vi.useFakeTimers()
  isLocked = options.isLocked ?? false
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('Audio', FakeAudio)
  vi.stubGlobal('window', { location: { protocol: 'http:' } })
  vi.stubGlobal('document', Object.assign(new EventTarget(), { querySelector: () => new EventTarget() }))
}

/** The first click of the player on the page. */
export function click(): void {
  isLocked = false
  unlocking.forEach(resolve => resolve())
  unlocking = []
  document.dispatchEvent(new Event('click'))
}

function hear({ output, playbackRate }: FakeSource): Heard[] {
  const panner = output instanceof FakePanner ? output : null
  const gain = panner ? panner.output : output
  // Howler also plays an empty sound to unlock the audio.
  return gain instanceof FakeGain ? [{ volume: gain.gain.value, pan: panner?.pan.value ?? 0, rate: playbackRate.value }] : []
}

/** What the player hears, from the loudest to the quietest. */
export function listen(): Heard[] {
  return [...playing].flatMap(hear).sort((a, b) => b.volume - a.volume)
}

/** A file that lasts this many seconds. The ones with another content have another URL. An empty file cannot be read. */
export function createFile(seconds: number, content = 'a'): string {
  return `data:audio/wav;base64,${btoa(content.repeat(seconds))}`
}
