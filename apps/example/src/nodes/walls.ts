import type { Engine } from '@ineka/engine'
import { Collider } from '@ineka/collision'
import { Name, Transform } from '@ineka/engine'
import { definePrefab, spawnPrefab } from '@ineka/scene'
import { DeathZone } from '../traits'

const THICKNESS = 100

/** Around the screen, just out of sight. */
export function createWalls(engine: Engine, width: number, height: number): void {
  const horizontal = Collider({ width: width + 2 * THICKNESS, height: THICKNESS })
  const vertical = Collider({ width: THICKNESS, height })
  const Wall = definePrefab({ traits: () => [Transform()] })

  spawnPrefab(engine, Wall, [Name({ value: 'Top Wall' }), Transform({ x: width / 2, y: -THICKNESS / 2 }), horizontal])
  spawnPrefab(engine, Wall, [Name({ value: 'Left Wall' }), Transform({ x: -THICKNESS / 2, y: height / 2 }), vertical])
  spawnPrefab(engine, Wall, [Name({ value: 'Right Wall' }), Transform({ x: width + THICKNESS / 2, y: height / 2 }), vertical])
  spawnPrefab(engine, Wall, [Name({ value: 'Death Zone' }), Transform({ x: width / 2, y: height + THICKNESS }), horizontal, DeathZone()])
}
