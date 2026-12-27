/** A place where two shapes touch. */
export interface ManifoldPoint {
  x: number
  y: number
  /** Negative when it does not touch yet. */
  depth: number
  /** Which corner it is, to recognize it in the next step. */
  id: number
}

/** One side on which two shapes touch. */
export interface Surface {
  /** The direction that moves the first shape out of the second one. */
  normalX: number
  normalY: number
  depth: number
  pointCount: number
  readonly points: readonly [ManifoldPoint, ManifoldPoint]
}

/** On how many sides something can touch the same outline at once. */
export const MAX_SURFACES = 4

/** How two shapes touch, by the side on which they are the deepest. */
export interface Manifold extends Surface {
  /** An outline can touch on more sides: something in a corner has a wall and a floor. */
  readonly others: readonly Surface[]
  otherCount: number
}

/** The sides of an outline that something already touches, for a sweep. */
export interface Touched {
  /** The first node of the contact. */
  readonly a: number
  readonly normalX: number
  readonly normalY: number
  readonly others: readonly Surface[]
}

/** Where a moving shape hits another one. */
export interface Hit {
  /** When, from 0 to 1. */
  time: number
  normalX: number
  normalY: number
}

export function createManifold(): Manifold {
  return { ...createSurface(), others: Array.from({ length: MAX_SURFACES - 1 }, createSurface), otherCount: 0 }
}

export function createSurface(): Surface {
  return {
    normalX: 0,
    normalY: 0,
    depth: 0,
    pointCount: 0,
    points: [{ x: 0, y: 0, depth: 0, id: 0 }, { x: 0, y: 0, depth: 0, id: 0 }],
  }
}
