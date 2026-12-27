import type { Engine, NodeId } from '@ineka/engine'
import { Collider, collisionPlugin, moveAndSlide } from '@ineka/collision'
import { addChild, createNode, Transform } from '@ineka/engine'
import { isKeyDown, keyboardPlugin } from '@ineka/keyboard'
import { getPointer, pointerPlugin } from '@ineka/pointer'
import { Model, Transform3D } from '@ineka/three'
import * as THREE from 'three'

const SPEED = 5
const TURN = 2.5

function createBox(width: number, height: number, depth: number, color: string, opacity = 1): THREE.Mesh {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshLambertMaterial({ color, opacity, transparent: opacity < 1 }),
  )
  box.castShadow = box.receiveShadow = true
  return box
}

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true })).use(pointerPlugin()).use(collisionPlugin())

  createNode(engine, [Transform3D({ height: -0.5 }), Model({ object: createBox(22, 1, 12, '#9a9da3', 0.3) })])
  function createWall(x: number, y: number, width: number, depth: number, height: number): void {
    createNode(engine, [
      Transform({ x, y }),
      Transform3D({ height: height / 2 }),
      Model({ object: createBox(width, height, depth, '#9a9da3') }),
      Collider({ width, height: depth }),
    ])
  }
  createWall(0, -5.75, 22, 0.5, 0.6)
  createWall(0, 5.75, 22, 0.5, 0.6)
  createWall(-10.75, 0, 0.5, 11, 0.6)
  createWall(10.75, 0, 0.5, 11, 0.6)
  createWall(-4, -2, 2, 2, 2)
  createWall(1, 3, 3, 1.5, 1.2)
  createWall(6, -1.5, 1.5, 4, 1.6)

  // #region tank
  const tank: NodeId = createNode(engine, [
    Transform({ x: -7, y: 2.5 }),
    Transform3D({ height: 0.5 }),
    Model({ object: createBox(2, 0.7, 1.4, '#2b90ff') }),
    Collider({ radius: 1 }),
  ])
  const turret: NodeId = createNode(engine, [
    Transform(),
    Transform3D({ height: 0.6 }),
    Model({ object: createBox(1, 0.5, 0.9, '#ffffff') }),
  ])
  const barrel: NodeId = createNode(engine, [
    Transform({ x: 1 }),
    Transform3D({ pitch: 0.1 }),
    Model({ object: createBox(1.4, 0.2, 0.2, '#e9525c') }),
  ])
  addChild(engine, tank, turret)
  addChild(engine, turret, barrel)

  engine.addSystem('fixed-step', (engine, delta) => {
    const { rotation, worldX, worldY } = engine.get(Transform).data
    const turn = Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))
    const drive = Number(isKeyDown(engine, 'UP')) - Number(isKeyDown(engine, 'DOWN'))
    rotation[tank] += turn * TURN * delta
    const distance = drive * SPEED * delta
    moveAndSlide(engine, tank, Math.cos(rotation[tank]) * distance, Math.sin(rotation[tank]) * distance)

    const pointer = getPointer(engine)
    if (pointer) {
      const { x, y } = pointer.world
      rotation[turret] = Math.atan2(y - worldY[tank], x - worldX[tank]) - rotation[tank]
    }
  }, { name: 'tank', before: 'collision' })
  // #endregion tank
}
