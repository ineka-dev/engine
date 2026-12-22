import type { Engine } from '@ineka/engine'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { Shape } from '@ineka/pixi'
import { easeOutQuad, tween } from '@ineka/tween'

const TILE = 40
const MAP = [
  '################',
  '#..............#',
  '#..##....##....#',
  '#..#......#....#',
  '#......#.......#',
  '#..#......#....#',
  '#..##....##....#',
  '#..............#',
  '################',
]
const center = (tile: number): number => tile * TILE + TILE / 2

// #region player
const GridPlayer = defineTrait({ column: 1, row: 1, isMoving: false }, { name: 'GridPlayer' })

const playerSystem = defineSystem([GridPlayer], (engine, delta, id, player) => {
  const { column, row, isMoving } = player.data
  if (isMoving[id])
    return

  const right = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
  const down = right === 0 ? Number(isKeyDown(engine, 'DOWN')) - Number(isKeyDown(engine, 'UP')) : 0
  if ((right === 0 && down === 0) || MAP[row[id] + down][column[id] + right] === '#')
    return

  column[id] += right
  row[id] += down
  isMoving[id] = 1
  tween(engine, id, Transform, { x: center(column[id]), y: center(row[id]) }, {
    duration: 0.13,
    ease: easeOutQuad,
    onComplete: () => engine.get(GridPlayer).data.isMoving[id] = 0,
  })
})
// #endregion player

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  MAP.forEach((line, row) => [...line].forEach((tile, column) => {
    if (tile === '#')
      createNode(engine, [Transform({ x: center(column), y: center(row) }), Shape({ width: 38, height: 38, cornerRadius: 4, color: '#2b3445' })])
  }))
  createNode(engine, [
    GridPlayer(),
    Transform({ x: center(1), y: center(1) }),
    Shape({ width: 28, height: 28, cornerRadius: 6, color: '#ffb020' }),
  ])
  engine.addSystem('step', playerSystem, { name: 'player' })
}
