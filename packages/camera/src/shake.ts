export interface ShakeOptions {
  /** How far the view moves at the start, in pixels of the view, whatever the zoom. 10 by default. */
  strength?: number
  /** In seconds. 0.3 by default. */
  duration?: number
  /** How far the view turns at the start, in radians. 0 by default. */
  rotation?: number
}

/** A movement around zero that fades out. */
export class Shake {
  public x = 0
  public y = 0
  public rotation = 0

  private _strength = 0
  private _rotation = 0
  private _duration = 0
  private _time = 0

  /** How much is left, from 1 to 0. It fades fast, then slowly. */
  private get _left(): number {
    return this._time < this._duration ? (1 - this._time / this._duration) ** 2 : 0
  }

  /** A weaker shake does not stop a stronger one. */
  public start({ strength = 10, duration = 0.3, rotation = 0 }: ShakeOptions): void {
    const isWeaker = strength < this._strength * this._left && rotation <= this._rotation * this._left
    if (isWeaker || !(duration > 0))
      return
    this._strength = strength
    this._rotation = rotation
    this._duration = duration
    this._time = 0
  }

  public update(delta: number): void {
    this._time += delta
    const left = this._left
    // Waves that are never in step with each other look random, and the same at any frame rate.
    const angle = this._time * Math.PI * 2
    this.x = this._strength * left * wave(angle, 13, 23, 1)
    this.y = this._strength * left * wave(angle, 17, 11, 2)
    this.rotation = this._rotation * left * wave(angle, 7, 19, 3)
  }
}

/** From -1 to 1, with two frequencies in Hz. */
function wave(angle: number, a: number, b: number, phase: number): number {
  return Math.sin(angle * a + phase) * 0.6 + Math.sin(angle * b + phase * 2) * 0.4
}
