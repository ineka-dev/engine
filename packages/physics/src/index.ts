import type { DebugDraw, Plugin, Point } from '@ineka/engine'
import { Transform } from '@ineka/engine'
import { Solver } from './Solver'
import { Velocity } from './traits'

declare module '@ineka/engine' {
  interface EngineContext {
    /** Change `gravity.x` and `gravity.y` at any time, in units per second squared. */
    physics?: { readonly gravity: Point }
  }
}

export { applyForce, applyImpulse } from './impulses'
export { Body, Velocity } from './traits'
export type { BodyType } from './traits'

export interface PhysicsPluginOptions {
  /**
   * In units per second squared. A number pulls down, and 0 is for games seen from above.
   * By default, 10 meters per second squared: 1000 in pixels, or 10 with `collisionPlugin({ unitsPerMeter: 1 })`.
   */
  gravity?: number | Point
}

/** How far ahead the `Velocities` debug layer looks, in seconds. */
const LOOK_AHEAD = 0.25

/**
 * A Plugin that moves the nodes with a `Velocity`, and makes the ones with a `Body` fall, collide and bounce.
 * It needs `collisionPlugin`.
 *
 * It adds one `fixed-step` system, `physics`, which runs after `collision`.
 * - Before `collision`: change speeds and apply forces, to see the result in this step.
 * - After `physics`: react to contacts. Bounces are done, so destroying a node does not cancel them.
 *
 * @example
 * ```ts
 * engine.use(collisionPlugin())
 * engine.use(physicsPlugin({ gravity: 1200 }))
 * ```
 */
export function physicsPlugin({ gravity }: PhysicsPluginOptions = {}): Plugin {
  return {
    id: 'physics',
    requires: ['collision'],
    install(engine) {
      const pull = gravity ?? 10 * engine.context.collision!.shapes.unitsPerMeter
      const physics = { gravity: typeof pull === 'number' ? { x: 0, y: pull } : { ...pull } }
      const solver = new Solver(engine, physics.gravity)
      engine.context.physics = physics
      engine.debugLayers.set('Velocities', drawVelocities)
      engine.addSystem('fixed-step', (_, delta) => solver.step(delta), { name: 'physics', after: 'collision' })
      return () => {
        delete engine.context.physics
        engine.debugLayers.delete('Velocities')
      }
    },
  }
}

/** Draws a line from each node to where it will be in a moment, if nothing stops it. */
function drawVelocities(draw: DebugDraw): void {
  const query = draw.engine.query(Transform, Velocity)
  const [{ data: { worldX, worldY } }, { data: { x, y } }] = query.traits
  for (let i = 0; i < query.activeNodeCount; i++) {
    const id = query.activeNodes[i]
    if (x[id] !== 0 || y[id] !== 0)
      draw.line(worldX[id], worldY[id], worldX[id] + x[id] * LOOK_AHEAD, worldY[id] + y[id] * LOOK_AHEAD, '#facc15')
  }
}
