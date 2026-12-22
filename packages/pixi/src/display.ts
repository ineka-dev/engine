import { defineTrait, Transform } from '@ineka/engine'

/**
 * Global Trait Definition for how a node is shown, with its children.
 * It works with anything that is drawn, and on a node that only groups others.
 *
 * @example
 * ```ts
 * const hud = createNode(engine, [Display({ fixed: true, z: 100 })])
 * addChild(engine, hud, scoreLabel)
 * ```
 */
export const Display = defineTrait({
  /**
   * What is higher is drawn over what is lower, among the children of the same node.
   * Without it, z is 0. A child is drawn over its parent, or behind it when its z is negative.
   * A parent that draws nothing and has no `Display` does not count.
   */
  z: 0,
  /** From 0 to 1. */
  alpha: 1,
  visible: true,
  /**
   * Keeps the node on screen, whatever the camera shows. Its world position is then a position in
   * the view, where (0, 0) is the top left. Such nodes are drawn over all the other ones.
   */
  fixed: false,
}, {
  name: 'Display',
  plugin: 'pixi',
  // Both: the Transform given to `createNode` is used first, and one is only added without it.
  requires: [Transform],
  autoAdd: [Transform],
  editor: { fields: { alpha: { type: 'slider', min: 0, max: 1, step: 0.01 } } },
})
