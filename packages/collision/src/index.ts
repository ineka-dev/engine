import type { Plugin } from '@ineka/engine'
import { EngineError } from '@ineka/engine'
import { CollisionWorld } from './CollisionWorld'
import { drawColliders } from './debug'

declare module '@ineka/engine' {
  interface EngineContext {
    /** What touches what. Read it with the functions of `@ineka/collision`. */
    collision?: CollisionWorld
  }
}

export { moveAndSlide } from './character'
export type { CharacterHit, MoveResult } from './character'
export { Collider } from './Collider'
export type { CollisionWorld } from './CollisionWorld'
export type { Contact, ContactPair, ContactPoint, ContactSurface } from './ContactPair'
export { forEachContact, forEachContactEnded, forEachContactStarted, isTouching } from './contacts'
export type { ContactSide } from './contacts'
export type { Outline } from './outline'
export { queryArea, queryPoint, raycast } from './queries'
export type { Area, FindOptions, RaycastHit } from './queries'

export interface CollisionPluginOptions {
  /**
   * How many units one meter is in your game: 100 for a game in pixels, 1 for a game in meters.
   * It decides how deep things at rest stay in each other, and how strong the gravity of `@ineka/physics` is by default.
   * @default 100
   */
  unitsPerMeter?: number
}

/**
 * A Plugin that finds which nodes with a `Collider` touch, at each fixed step, in a system named `collision`.
 * It moves nothing by itself: see `@ineka/physics`, `moveAndSlide`, or react to the contacts.
 *
 * Any `fixed-step` system can read the contacts. One that runs after `collision` sees those of this step,
 * and one that runs before it sees those of the last step.
 *
 * @example
 * ```ts
 * engine.use(collisionPlugin())
 * engine.addSystem('fixed-step', () => {
 *   forEachContactStarted(engine, Ball, Brick, (ball, brick) => destroyNode(engine, brick))
 * }, { name: 'break-bricks', after: 'collision' })
 * ```
 */
export function collisionPlugin({ unitsPerMeter = 100 }: CollisionPluginOptions = {}): Plugin {
  return {
    id: 'collision',
    install(engine) {
      if (!(unitsPerMeter > 0 && unitsPerMeter < Number.POSITIVE_INFINITY))
        throw new EngineError(engine, 'ENGINE:FAILURE', `Cannot install collisionPlugin: unitsPerMeter must be more than 0, got ${unitsPerMeter}`)
      const world = new CollisionWorld(engine, unitsPerMeter)
      engine.context.collision = world
      engine.debugLayers.set('Colliders', drawColliders)
      engine.addSystem('fixed-step', () => world.step(), { name: 'collision' })
      return () => {
        delete engine.context.collision
        engine.debugLayers.delete('Colliders')
      }
    },
  }
}
