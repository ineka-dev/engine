import type { Engine } from '@ineka/engine'
import { Collider } from '@ineka/collision'
import { Name, Transform } from '@ineka/engine'
import { Shape } from '@ineka/pixi'
import { definePrefab, spawnPrefab } from '@ineka/scene'
import { Brick } from '../traits'

const ROWS = 5
const COLUMNS = 10
const WIDTH = 60
const HEIGHT = 20
const GAP = 10

// Nothing moves it, so it needs no Body.
const BrickPrefab = definePrefab({
  traits: () => [
    Name({ value: 'Brick' }),
    Transform(),
    Shape({ width: WIDTH, height: HEIGHT, cornerRadius: 3, color: '#34c759' }),
    Collider({ width: WIDTH, height: HEIGHT }),
    Brick(),
  ],
})

export function createBricks(engine: Engine, screenWidth: number): void {
  const left = (screenWidth - COLUMNS * (WIDTH + GAP) + GAP + WIDTH) / 2
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++)
      spawnPrefab(engine, BrickPrefab, [Transform({ x: left + column * (WIDTH + GAP), y: 70 + row * (HEIGHT + GAP) })])
  }
}
