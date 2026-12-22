import type { Engine } from '@ineka/engine'
import { createNode, destroyNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Shape, Text } from '@ineka/pixi'
import { getPointer, isPointerPressed, pointerPlugin } from '@ineka/pointer'
import { definePrefab, loadScene, saveScene, spawnPrefab } from '@ineka/scene'

const COLORS = ['#4a90ff', '#ffb020', '#f87171', '#d5dbe6']

function getRandomColor(): string {
  return COLORS[Math.floor(Math.random() * COLORS.length)]
}

const Flower = definePrefab({
  traits: () => [
    Transform(),
    Shape({ width: 4, height: 40, color: '#4ade80', anchorY: 0 }),
  ],
  children: [definePrefab({
    traits: () => [
      Transform(),
      Shape({ kind: 'circle', width: 26, height: 26, color: getRandomColor() }),
    ],
  })],
})

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin()).use(pointerPlugin())
  const info = createNode(engine, [
    Transform({ x: 320, y: 24 }),
    Text({ text: 'Nothing saved yet', size: 15, color: '#9aa4b5' }),
  ])

  // #region save
  let garden = createNode(engine, [Transform()])
  let save = JSON.stringify(saveScene(engine, garden))

  engine.addSystem('step', () => {
    const pointer = getPointer(engine)
    if (pointer && isPointerPressed(engine))
      spawnPrefab(engine, Flower, [Transform({ ...pointer.world })], { parent: garden })

    if (isKeyPressed(engine, 'S')) {
      save = JSON.stringify(saveScene(engine, garden))
      engine.get(Text).data.text[info] = `Saved: ${save.length} characters of JSON`
    }
    if (isKeyPressed(engine, 'L')) {
      destroyNode(engine, garden)
      garden = loadScene(engine, JSON.parse(save))[0]
    }
  }, { name: 'garden' })
  // #endregion save
}
