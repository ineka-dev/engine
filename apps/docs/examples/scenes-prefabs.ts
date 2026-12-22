import type { Engine } from '@ineka/engine'
import { defineSystem, defineTrait, destroyNode, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'
import { definePrefab, spawnPrefab } from '@ineka/scene'

const Drive = defineTrait({ speed: 90 }, { name: 'Drive' })

const driveSystem = defineSystem([Transform, Drive], (engine, delta, id, { data }, drive) => {
  data.x[id] += drive.data.speed[id] * delta
  if (data.x[id] > 720)
    destroyNode(engine, id)
})

// #region prefabs
const Gun = definePrefab({
  traits: () => [
    Transform(),
    Shape({ width: 34, height: 6, anchorX: 0, color: '#d5dbe6' }),
  ],
})

const Tank = definePrefab({
  traits: () => [
    Transform({ x: -60 }),
    Shape({ width: 44, height: 34, cornerRadius: 6, color: '#4a90ff' }),
    Drive(),
  ],
  children: [Gun],
})

// The same tank, with another color and speed, twice as big, and two more guns.
const Boss = definePrefab({
  from: Tank,
  traits: () => [
    Transform({ scaleX: 2, scaleY: 2 }),
    Shape({ color: '#f87171' }),
    Drive({ speed: 60 }),
  ],
  children: [
    definePrefab({ from: Gun, traits: () => [Transform({ y: -11 })] }),
    definePrefab({ from: Gun, traits: () => [Transform({ y: 11 })] }),
  ],
})
// #endregion prefabs

export function setup(engine: Engine): void {
  let count = 0
  let wait = 0
  engine.addSystem('fixed-step', (engine, delta) => {
    wait -= delta
    if (wait > 0)
      return
    wait = 0.9
    const row = count++ % 3
    spawnPrefab(engine, row === 1 ? Boss : Tank, [Transform({ y: 60 + row * 120 })])
  }, { name: 'spawn' })

  engine.addSystem('fixed-step', driveSystem, { name: 'drive' })
}
