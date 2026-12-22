import type { Engine, NodeId, NodeRef, Point } from '@ineka/engine'
import type { Howl } from 'howler'
import type { PlaySoundOptions } from './Voice'
import { getTransformParent, NO_NODE, resolveNodeRef, Transform } from '@ineka/engine'
import { Howler } from 'howler'
import { Audio } from './Audio'
import { hasFailed } from './howl'
import { clamp, Voice } from './Voice'

interface Level {
  volume: number
  isMuted: boolean
}

/** What plays in one engine, and how loud. */
export class Mixer {
  public readonly voices: Set<Voice> = new Set()
  /** The nodes with `autoplay` that have not been played yet. */
  public readonly waiting: Set<NodeId> = new Set()
  public music: Voice | null = null
  /** A node to listen from, in place of the center of the view. */
  public listener: NodeRef = NO_NODE

  private readonly _levels: Map<string | undefined, Level> = new Map()
  /** The names already warned about: a missing sound is often played again and again. */
  private readonly _missing: Set<string> = new Set()
  private readonly _heard = { volume: 1, pan: 0 }
  private readonly _source: Point = { x: 0, y: 0 }
  private readonly _ear: Point = { x: 0, y: 0 }
  /** What the right of the player is in the world. */
  private readonly _right: Point = { x: 1, y: 0 }
  private _hasEar: boolean = false

  constructor(public readonly engine: Engine) {}

  /** The volume of a group, or the main one without a name. */
  public getLevel(group?: string): Level {
    let level = this._levels.get(group)
    if (!level) {
      level = { volume: 1, isMuted: false }
      this._levels.set(group, level)
    }
    return level
  }

  /** What to multiply the volume of the sounds of a group by. */
  public getGain(group: string): number {
    const main = this.getLevel()
    const level = this.getLevel(group)
    return main.isMuted || level.isMuted ? 0 : main.volume * level.volume
  }

  public findSound(name: string): Howl | null {
    const asset = this.engine.context.assets?.get(name) as Howl | null | undefined
    // Not `instanceof`: the game can have two copies of howler.
    return typeof asset?.play === 'function' && typeof asset.stereo === 'function' ? asset : null
  }

  /** Finds a sound that should be there. */
  public requireSound(name: string): Howl | null {
    const howl = this.findSound(name)
    if (!howl && !this._missing.has(name)) {
      this._missing.add(name)
      const isThere = this.engine.context.assets?.get(name) !== undefined
      console.warn(isThere
        ? `The asset "${name}" is not a sound: load it with the soundLoader of @ineka/howler`
        : `The sound "${name}" is not loaded: load it first with loadAssets, from @ineka/assets`)
    }
    return howl
  }

  /** The sound of a node, or null when it has none or when it is not loaded yet. */
  public findNodeSound(nodeId: NodeId): Howl | null {
    const { data } = this.engine.get(Audio)
    return data.sound[nodeId] ?? (data.asset[nodeId] ? this.findSound(data.asset[nodeId]) : null)
  }

  /** Returns null when the sound cannot be played, for example on a machine without audio. */
  public start(howl: Howl, options: PlaySoundOptions, nodeId?: NodeId): Voice | null {
    if (Howler.noAudio || hasFailed(howl) || howl.state() === 'unloaded')
      return null
    // Without this name, howler would resume a paused sound of the same Howl instead of starting one.
    const id = howl.play('__default')
    if (id == null)
      return null
    this._placeListener()
    const voice = new Voice(this, howl, id, options, nodeId)
    this.voices.add(voice)
    return voice
  }

  public forget(voice: Voice): void {
    this.voices.delete(voice)
    if (this.music === voice)
      this.music = null
    if (voice.nodeId !== NO_NODE)
      this.clearSoundId(voice)
  }

  /** Marks a node as silent, unless it has started another sound since. */
  public clearSoundId({ nodeId, id }: Voice): void {
    const { data } = this.engine.get(Audio)
    if (data.soundId[nodeId] === id)
      data.soundId[nodeId] = -1
  }

  public update(elapsed: number): void {
    if (this.voices.size > 0)
      this._placeListener()
    for (const voice of this.voices)
      voice.update(elapsed)
  }

  /** Applies a change of volume now: a tab in the background has no next frame. */
  public sync(): void {
    for (const voice of this.voices)
      voice.sync()
  }

  /** Pauses what is playing. What starts during the pause is heard: the sounds of a menu, for example. */
  public setPaused(isPaused: boolean): void {
    for (const voice of this.voices) {
      voice.isPausedByEngine = isPaused
      voice.sync()
    }
  }

  public stopAll(): void {
    for (const voice of this.voices)
      voice.stop()
    this.waiting.clear()
  }

  /** How a sound is heard from where the listener is, or null when its position does not matter. */
  public hear(voice: Voice): { volume: number, pan: number } | null {
    if (!(voice.range > 0) || !this._hasEar || !this._locate(voice))
      return null
    const dx = this._source.x - this._ear.x
    const dy = this._source.y - this._ear.y
    this._heard.volume = clamp(1 - Math.hypot(dx, dy) / voice.range, 0, 1)
    this._heard.pan = clamp((dx * this._right.x + dy * this._right.y) / voice.range, -1, 1)
    return this._heard
  }

  private _placeListener(): void {
    const { _ear: ear, _right: right } = this
    const view = this.engine.context.view
    if (view) {
      const center = view.viewToWorld(view.width / 2, view.height / 2)
      const edge = view.viewToWorld(view.width, view.height / 2)
      // The right of the screen is not the right of the world when the camera is turned.
      const distance = Math.hypot(edge.x - center.x, edge.y - center.y) || 1
      right.x = (edge.x - center.x) / distance
      right.y = (edge.y - center.y) / distance
      ear.x = center.x
      ear.y = center.y
    }
    else {
      right.x = 1
      right.y = 0
    }
    this._hasEar = this._readPosition(resolveNodeRef(this.engine, this.listener), ear) || view !== undefined
  }

  private _locate(voice: Voice): boolean {
    if (voice.nodeId !== NO_NODE)
      return this._readPosition(voice.nodeId, this._source)
    if (!voice.at)
      return false
    this._source.x = voice.at.x
    this._source.y = voice.at.y
    return true
  }

  /**
   * Reads the world position of a node. It is computed here because a sound can start at any time,
   * and `worldX` is only right after the `transform` phase.
   */
  private _readPosition(nodeId: NodeId, target: Point): boolean {
    if (nodeId === NO_NODE || !this.engine.has(nodeId, Transform))
      return false
    const { data } = this.engine.get(Transform)
    target.x = data.x[nodeId]
    target.y = data.y[nodeId]
    for (let parent = getTransformParent(this.engine, nodeId); parent !== NO_NODE; parent = getTransformParent(this.engine, parent)) {
      const x = target.x * data.scaleX[parent]
      const y = target.y * data.scaleY[parent]
      const cos = Math.cos(data.rotation[parent])
      const sin = Math.sin(data.rotation[parent])
      target.x = data.x[parent] + x * cos - y * sin
      target.y = data.y[parent] + x * sin + y * cos
    }
    return true
  }
}
