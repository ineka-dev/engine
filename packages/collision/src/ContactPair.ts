import type { Engine, NodeId } from '@ineka/engine'
import type { Manifold, ManifoldPoint, Surface } from './manifold'

/**
 * How two nodes touch. The values change at each step: use them inside of the callback that receives them.
 */
export interface Contact {
  /** The direction that moves the first node out of the second one. Its length is 1. */
  readonly normalX: number
  readonly normalY: number
  /** How deep they are in each other, in the unit of the game. */
  readonly depth: number
  /** Where they touch, in the world. */
  readonly x: number
  readonly y: number
  /** Whether one of the two is a sensor: nothing is blocked. */
  readonly isSensor: boolean
}

/** Two sides are the same in the next step when their directions are this close: about 25 degrees. */
const SAME_SIDE = 0.9
const NO_SURFACES: readonly ContactSurface[] = []

/** A corner of a contact, with what physics has to remember about it. */
export interface ContactPoint extends ManifoldPoint {
  normalImpulse: number
  tangentImpulse: number
}

/** One side on which two nodes touch, with what physics has to remember about it. */
export interface ContactSurface extends Surface {
  readonly points: readonly [ContactPoint, ContactPoint]
}

/** The contact, seen by the second node. */
class ReversedContact implements Contact {
  constructor(private readonly _pair: ContactPair) {}

  public get normalX(): number { return -this._pair.normalX }
  public get normalY(): number { return -this._pair.normalY }
  public get depth(): number { return this._pair.depth }
  public get x(): number { return this._pair.x }
  public get y(): number { return this._pair.y }
  public get isSensor(): boolean { return this._pair.isSensor }
}

/** Two nodes that touch, from the first step they do until the one after the last. */
export class ContactPair implements Contact, ContactSurface {
  public normalX: number = 0
  public normalY: number = 0
  public depth: number = 0
  public isSensor: boolean = false
  public isEnded: boolean = false
  public isADestroyed: boolean = false
  public isBDestroyed: boolean = false
  public pointCount: number = 0
  public readonly points: readonly [ContactPoint, ContactPoint] = [createPoint(), createPoint()]
  /** The other sides on which they touch, for an outline. */
  public others: readonly ContactSurface[] = NO_SURFACES

  private _reversed: ReversedContact | null = null
  /** The traits that a destroyed node had. */
  private _traitsA: number[] | null = null
  private _traitsB: number[] | null = null

  constructor(public readonly a: NodeId, public readonly b: NodeId) {}

  public get x(): number { return this._average('x') }
  public get y(): number { return this._average('y') }
  /** The same contact, for callbacks that get `b` first. */
  public get reversed(): Contact { return this._reversed ??= new ReversedContact(this) }

  public update(manifold: Manifold, isSensor: boolean): void {
    if (manifold.otherCount > 0 || this.others.length > 0) {
      this._updateAll(manifold)
      this.isSensor = isSensor
      return
    }
    this.normalX = manifold.normalX
    this.normalY = manifold.normalY
    this.depth = manifold.depth
    this.isSensor = isSensor

    // The impulses of the last step are a good first guess for this one, for the same corners.
    const [first, second] = this.points
    const { pointCount: count } = this
    const [firstId, firstNormal, firstTangent] = [first.id, first.normalImpulse, first.tangentImpulse]
    const [secondId, secondNormal, secondTangent] = [second.id, second.normalImpulse, second.tangentImpulse]
    this.pointCount = manifold.pointCount
    for (let i = 0; i < manifold.pointCount; i++) {
      const source = manifold.points[i]
      const point = this.points[i]
      const isFirst = count > 0 && source.id === firstId
      const isSecond = count > 1 && source.id === secondId
      point.x = source.x
      point.y = source.y
      point.depth = source.depth
      point.id = source.id
      point.normalImpulse = isFirst ? firstNormal : isSecond ? secondNormal : 0
      point.tangentImpulse = isFirst ? firstTangent : isSecond ? secondTangent : 0
    }
  }

  /** Same as `update`, when they touch on several sides: which one is the first can change. */
  private _updateAll(manifold: Manifold): void {
    const before = [this as ContactSurface, ...this.others].map(copySurface)
    const now = [manifold as Surface, ...manifold.others.slice(0, manifold.otherCount)].map(copySurface)
    for (const surface of now) {
      for (const point of surface.points.slice(0, surface.pointCount)) {
        for (const old of before) {
          const same = old.points.find((other, i) => i < old.pointCount && other.id === point.id)
          if (same && old.normalX * surface.normalX + old.normalY * surface.normalY > SAME_SIDE)
            [point.normalImpulse, point.tangentImpulse] = [same.normalImpulse, same.tangentImpulse]
        }
      }
    }
    const [first, ...others] = now
    this.normalX = first.normalX
    this.normalY = first.normalY
    this.depth = first.depth
    this.pointCount = first.pointCount
    first.points.forEach((point, i) => Object.assign(this.points[i], point))
    this.others = others.length > 0 ? others : NO_SURFACES
  }

  /** Remembers a node that is being destroyed, while its traits are still there. */
  public forget(engine: Engine, nodeId: NodeId): void {
    const traits = engine.signatures.map(chunk => chunk[nodeId])
    if (nodeId === this.a) {
      this.isADestroyed = true
      this._traitsA = traits
    }
    else {
      this.isBDestroyed = true
      this._traitsB = traits
    }
  }

  /** Whether one of the two nodes has a trait, or had it when it was destroyed. */
  public hasTrait(engine: Engine, isA: boolean, traitId: number): boolean {
    const chunk = traitId >>> 5
    const traits = isA ? this._traitsA : this._traitsB
    const bits = traits ? traits[chunk] : engine.signatures[chunk]?.[isA ? this.a : this.b]
    return ((bits ?? 0) & (1 << (traitId & 31))) !== 0
  }

  private _average(key: 'x' | 'y'): number {
    const [first, second] = this.points
    return this.pointCount > 1 ? (first[key] + second[key]) / 2 : first[key]
  }
}

function copySurface({ normalX, normalY, depth, pointCount, points }: Surface | ContactSurface): ContactSurface {
  return { normalX, normalY, depth, pointCount, points: [{ ...createPoint(), ...points[0] }, { ...createPoint(), ...points[1] }] }
}

function createPoint(): ContactPoint {
  return { x: 0, y: 0, depth: 0, id: 0, normalImpulse: 0, tangentImpulse: 0 }
}
