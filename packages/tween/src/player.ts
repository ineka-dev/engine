import type { Engine, NodeId, TraitInstance } from '@ineka/engine'
import type { Playback } from './playback'

/** Runs the tweens of one engine. */
export class Player {
  /** The number of the current frame, or -1 between two frames. */
  public frame: number = -1
  /** Nothing plays in a destroyed engine. */
  public isEngineDestroyed: boolean = false

  private _frameCount: number = 0
  private _playing: Playback[] = []
  /** What has to stop with each node. */
  private _byNode: Map<NodeId, Playback[]> = new Map()
  private _watchedTraits: Set<string> = new Set()

  constructor(public readonly engine: Engine) {
    if (engine.phase !== null)
      this.frame = 0
    engine.on('beforeStep', () => this.frame = ++this._frameCount)
    engine.on('afterStep', () => this.frame = -1)
    engine.on('destroy', () => this.isEngineDestroyed = true)
    engine.on('nodeDestroyed', nodeId => this._stopOn(nodeId))
    engine.addSystem('step', (_, delta) => this._run(delta), { name: 'tween' })
  }

  public add(playback: Playback): void {
    this._playing.push(playback)
    if (playback.nodeId === null)
      return
    const sameNode = this._byNode.get(playback.nodeId)
    if (sameNode)
      sameNode.push(playback)
    else
      this._byNode.set(playback.nodeId, [playback])
  }

  /** Forgets a playback that has ended. The list of what is playing is cleaned while it runs. */
  public remove(playback: Playback): void {
    if (playback.nodeId === null)
      return
    const sameNode = this._byNode.get(playback.nodeId)
    const index = sameNode?.indexOf(playback) ?? -1
    if (index === -1)
      return
    sameNode!.splice(index, 1)
    if (sameNode!.length === 0)
      this._byNode.delete(playback.nodeId)
  }

  public getByNode(nodeId: NodeId): readonly Playback[] {
    return this._byNode.get(nodeId) ?? []
  }

  /** Stops the tweens of a trait as soon as a node loses it: it can get a new one in the same frame. */
  public watch(trait: TraitInstance): void {
    const id = `tween:${trait.def.id}`
    if (this._watchedTraits.has(id))
      return
    this._watchedTraits.add(id)
    // As a plugin of its own. Otherwise, a tween started while another plugin or a scene is being
    // installed would have its hook removed with it.
    this.engine.use({ id, install: () => void trait.onRemove(nodeId => this._stopOn(nodeId, trait)) })
  }

  public destroy(): void {
    for (const id of this._watchedTraits)
      this.engine.uninstall(id)
    for (const playback of [...this._playing])
      playback.stop()
    this._playing = []
  }

  private _stopOn(nodeId: NodeId, trait?: TraitInstance): void {
    const sameNode = this._byNode.get(nodeId)
    if (!sameNode)
      return
    for (const playback of [...sameNode]) {
      if (!trait || playback.trait === trait)
        playback.stop()
    }
  }

  private _run(delta: number): void {
    const playing = this._playing
    const count = playing.length
    const errors: unknown[] = []
    let kept = 0

    for (let i = 0; i < count; i++) {
      const playback = playing[i]
      // What was started earlier in this frame starts now, and not one frame ago.
      if (playback.isPlaying && !playback.isInSequence && playback.frame !== this.frame) {
        try {
          playback.advance(delta)
        }
        catch (error) {
          // The other tweens go on.
          playback.stop()
          errors.push(error)
        }
      }
      if (playback.isActive && !playback.isInSequence)
        playing[kept++] = playback
    }
    // The callbacks have started these ones.
    for (let i = count; i < playing.length; i++)
      playing[kept++] = playing[i]
    playing.length = kept

    if (errors.length > 0)
      throw errors.length === 1 ? errors[0] : new AggregateError(errors, errors.map(String).join(', '))
  }
}

const players = new WeakMap<Engine, Player>()

/** The player of an engine, installed the first time it is needed. */
export function getPlayer(engine: Engine): Player {
  if (!players.has(engine)) {
    engine.use({
      id: 'tween',
      install: () => {
        const player = new Player(engine)
        players.set(engine, player)
        return () => {
          player.destroy()
          // Kept after the end of the engine, to answer what async code still asks.
          if (!player.isEngineDestroyed)
            players.delete(engine)
        }
      },
    })
  }
  return players.get(engine)!
}
