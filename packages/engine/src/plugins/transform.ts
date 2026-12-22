import type { Plugin } from '../core/Engine'

/**
 * Computes the world transform of every node that has a Transform, attached to the root or not.
 * Installed by the engine itself.
 */
export function transformPlugin(): Plugin {
  return {
    id: 'transform',
    install(engine) {
      engine.addSystem('transform', () => engine.updateWorldTransforms(), { name: 'transform' })
    },
  }
}
