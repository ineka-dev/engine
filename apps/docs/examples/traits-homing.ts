import type { Engine, NodeId } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, destroyNode, getNodeRef, nodeRef, resolveNodeRef, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'

const Target = defineTrait({ angle: 0 }, { name: 'Target' })
const Missile = defineTrait({ target: nodeRef(), speed: 260 }, { name: 'Missile' })

function createTarget(engine: Engine): NodeId {
  return createNode(engine, [
    Target({ angle: Math.random() * 6 }),
    Transform({ x: 420, y: 180 }),
    Shape({ kind: 'circle', width: 30, height: 30, color: '#f87171' }),
  ])
}

const targetSystem = defineSystem([Target, Transform], (engine, delta, id, target, transform) => {
  target.data.angle[id] += 1.5 * delta
  transform.data.x[id] = 420 + Math.cos(target.data.angle[id]) * 150
  transform.data.y[id] = 180 + Math.sin(target.data.angle[id]) * 110
})

// #region missile
const missileSystem = defineSystem([Missile, Transform], (engine, delta, id, missile, transform) => {
  const { x, y, rotation } = transform.data
  const target = resolveNodeRef(engine, missile.data.target[id])
  // Another missile was faster: the target is gone, and this one explodes.
  if (target === -1) {
    destroyNode(engine, id)
    return
  }

  rotation[id] = Math.atan2(y[target] - y[id], x[target] - x[id])
  x[id] += Math.cos(rotation[id]) * missile.data.speed[id] * delta
  y[id] += Math.sin(rotation[id]) * missile.data.speed[id] * delta
  if (Math.hypot(x[target] - x[id], y[target] - y[id]) < 15)
    destroyNode(engine, target)
})
// #endregion missile

export function setup(engine: Engine): void {
  engine.addSystem('fixed-step', targetSystem, { name: 'targets' })
  engine.addSystem('fixed-step', missileSystem, { name: 'missiles' })
  engine.addSystem('fixed-step', () => {
    if (engine.query(Target).activeNodeCount > 0)
      return
    const target = getNodeRef(engine, createTarget(engine))
    for (let i = 0; i < 4; i++) {
      createNode(engine, [
        Missile({ target, speed: 160 + i * 30 }),
        Transform({ x: 20, y: 60 + i * 80 }),
        Shape({ width: 22, height: 8, cornerRadius: 4, color: '#ffb020' }),
      ])
    }
  }, { name: 'waves' })
}
