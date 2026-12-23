import type { Engine, NodeId } from '@ineka/engine'
import { assetsPlugin, loadAssets } from '@ineka/assets'
import { Camera, cameraPlugin } from '@ineka/camera'
import { Collider, collisionPlugin, forEachContactStarted, moveAndSlide } from '@ineka/collision'
import { addChild, addTrait, createNode, defineTrait, destroyNode, getNodeRef, Transform } from '@ineka/engine'
import { howlerPlugin, playSound, soundLoader } from '@ineka/howler'
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { applyImpulse, Body, physicsPlugin } from '@ineka/physics'
import { Display, Shape } from '@ineka/pixi'
import { getPointer, isPointerPressed, pointerPlugin } from '@ineka/pointer'
import { easeOutBack, tween } from '@ineka/tween'

/** One game that can do more with each package. The home page switches them on and off. */

const FLOOR = 320
const RUN = 220
const JUMP = 560
const GRAVITY = 1600

const Player = defineTrait({ speedY: 0, onFloor: true }, { name: 'Player' })
const Coin = defineTrait({}, { name: 'Coin' })

/** Where the player was: a switch does not send them back to the start. */
const last = { x: 90, y: FLOOR - 16 }

export function createParts(parts: ReadonlySet<string>): (engine: Engine) => Promise<void> {
  const has = (name: string): boolean => parts.has(name)

  return async (engine) => {
    if (has('keyboard'))
      engine.use(keyboardPlugin({ preventDefault: true }))
    if (has('pointer'))
      engine.use(pointerPlugin())
    if (has('collision'))
      engine.use(collisionPlugin())
    if (has('physics'))
      engine.use(physicsPlugin({ gravity: 1000 }))
    if (has('camera'))
      engine.use(cameraPlugin())
    if (has('howler')) {
      engine.use(howlerPlugin()).use(assetsPlugin({ loaders: [soundLoader], basePath: import.meta.env.BASE_URL }))
      await loadAssets(engine, { hit: 'sounds/hit.wav', break: 'sounds/break.wav' })
    }

    const createBox = (x: number, y: number, width: number, height: number, color: string, isMoving = false): NodeId => {
      const node = createNode(engine, [Transform({ x, y }), Shape({ width, height, color, cornerRadius: isMoving ? 5 : 0 })])
      if (has('collision'))
        addTrait(engine, node, Collider, { width, height })
      if (has('physics') && isMoving)
        addTrait(engine, node, Body, { friction: 0.5, bounce: 0.1 })
      return node
    }
    createBox(320, 420, 900, 200, '#454c68')
    createBox(-10, 0, 20, 1400, '#454c68')
    createBox(650, 0, 20, 1400, '#454c68')
    createBox(300, 220, 130, 14, '#454c68')
    for (const [x, y] of [[440, 302], [440, 266], [440, 230], [500, 302]])
      createBox(x, y, 36, 36, '#7780a3', true)

    for (const x of [260, 300, 340, 560, 590]) {
      const coin = createNode(engine, [Coin(), Transform({ x, y: x < 400 ? 190 : 296 }), Shape({ kind: 'circle', width: 16, height: 16, color: '#ffc857' })])
      if (has('collision'))
        addTrait(engine, coin, Collider, { radius: 8, isSensor: true })
    }

    const player = createNode(engine, [Player(), Transform(last), Display({ z: 1 })])
    if (has('collision'))
      addTrait(engine, player, Collider, { width: 28, height: 32 })
    // A child: it can stretch without changing the collider.
    const look = createNode(engine, [Transform({ y: 16 }), Shape({ width: 28, height: 32, cornerRadius: 7, color: '#f3f0e8', anchorY: 1 })])
    addChild(engine, engine.rootNode, player)
    addChild(engine, player, look)
    if (has('camera'))
      createNode(engine, [Camera({ target: getNodeRef(engine, player), zoom: 1.5, smoothing: 0.12, offsetY: -30, bounds: { x: 0, y: 0, width: 640, height: 360 } })])

    const stretch = (node: NodeId, width: number): void => {
      if (!has('tween'))
        return
      const { scaleX, scaleY } = engine.get(Transform).data
      scaleX[node] = width
      scaleY[node] = 1 / width
      tween(engine, node, Transform, { scaleX: 1, scaleY: 1 }, { duration: 0.25, ease: easeOutBack })
    }
    const play = (sound: string): void => {
      if (has('howler'))
        playSound(engine, sound, { volume: 0.5 })
    }

    engine.addSystem('fixed-step', (_, delta) => {
      const { speedY, onFloor } = engine.get(Player).data
      const { x, y } = engine.get(Transform).data
      const direction = has('keyboard') ? Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT')) : 0
      if (has('keyboard') && isKeyPressed(engine, 'SPACE') && onFloor[player]) {
        speedY[player] = -JUMP
        stretch(look, 0.8)
        play('hit')
      }
      const wasOnFloor = onFloor[player]
      const fall = speedY[player] = Math.min(800, speedY[player] + GRAVITY * delta)
      if (has('collision')) {
        const move = moveAndSlide(engine, player, direction * RUN * delta, fall * delta)
        onFloor[player] = Number(move.onFloor)
        if (move.onFloor || move.onCeiling)
          speedY[player] = 0
        for (const { node, normalX } of move.hits) {
          if (has('physics') && normalX !== 0 && engine.has(node, Body))
            applyImpulse(engine, node, -normalX * 26, 0)
        }
      }
      else {
        // Nothing is solid: the only floor is a number.
        x[player] = Math.max(14, Math.min(626, x[player] + direction * RUN * delta))
        y[player] = Math.min(FLOOR - 16, y[player] + fall * delta)
        onFloor[player] = Number(y[player] >= FLOOR - 16)
        if (onFloor[player])
          speedY[player] = 0
      }
      if (onFloor[player] && !wasOnFloor)
        stretch(look, 1.25)
      Object.assign(last, { x: x[player], y: y[player] })
    }, { name: 'player', before: has('collision') ? 'collision' : undefined })

    if (has('collision')) {
      engine.addSystem('fixed-step', () => forEachContactStarted(engine, Player, Coin, (_, coin) => {
        play('break')
        destroyNode(engine, coin)
      }), { name: 'coins', after: 'collision' })
    }
    if (has('pointer')) {
      engine.addSystem('step', () => {
        const pointer = getPointer(engine)
        if (pointer && isPointerPressed(engine))
          stretch(createBox(pointer.world.x, Math.min(pointer.world.y, FLOOR - 18), 36, 36, '#7780a3', true), 0.6)
      }, { name: 'boxes' })
    }
  }
}
