import type { Engine, Plugin, Point } from '@ineka/engine'
import { Collider, collisionPlugin } from '@ineka/collision'
import { createNode, defineSystem, defineTrait, Transform } from '@ineka/engine'
import { isKeyDown, isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { applyForce, Body, physicsPlugin } from '@ineka/physics'
import { Shape, Text } from '@ineka/pixi'

// #region plugin
declare module '@ineka/engine' {
  interface EngineContext {
    /** How hard the wind blows. Change `x` and `y` at any time. */
    wind?: Point
  }
}

/** What the wind can push. A bigger sail catches more of it. */
export const Sail = defineTrait({ size: 1 }, { name: 'Sail', plugin: 'wind' })

const windSystem = defineSystem([Sail], (engine, delta, id, sail) => {
  const { x, y } = engine.context.wind!
  applyForce(engine, id, x * sail.data.size[id], y * sail.data.size[id])
})

export function windPlugin({ x = 0, y = 0 }: Partial<Point> = {}): Plugin {
  return {
    id: 'wind',
    requires: ['physics'],
    install(engine) {
      const wind = { x, y }
      engine.context.wind = wind
      engine.addSystem('fixed-step', windSystem, { name: 'wind', before: 'collision' })
      engine.debugLayers.set('Wind', ({ line }) => {
        line(320, 180, 320 + wind.x / 4, 180 + wind.y / 4, '#4a90ff')
      })
      return () => {
        delete engine.context.wind
        engine.debugLayers.delete('Wind')
      }
    },
  }
}
// #endregion plugin

const snowSystem = defineSystem([Transform, Sail, Body], (engine, delta, id, transform) => {
  const { x, y } = transform.data
  const [nextX, nextY] = [(x[id] + 640) % 640, y[id] > 330 ? 0 : y[id]]
  if (nextX === x[id] && nextY === y[id])
    return
  x[id] = nextX
  y[id] = nextY
  engine.snap(id)
})

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true })).use(collisionPlugin()).use(physicsPlugin())
  engine.use(windPlugin())

  createNode(engine, [
    Transform({ x: 320, y: 345 }),
    Collider({ width: 900, height: 30 }),
    Shape({ width: 640, height: 30, color: '#2b3445' }),
  ])
  const label = createNode(engine, [Transform({ x: 320, y: 24 }), Text({ size: 14, color: '#9aa4b5' })])

  for (let i = 0; i < 80; i++) {
    createNode(engine, [
      Transform({ x: Math.random() * 640, y: Math.random() * 330 }),
      Shape({ kind: 'circle', width: 4, height: 4, color: '#d5dbe6' }),
      Body({ gravityScale: 0.1 + Math.random() * 0.1, damping: 2 }),
      Sail({ size: 0.5 + Math.random() }),
    ])
  }
  createNode(engine, [
    Transform({ x: 260, y: 300 }),
    Shape({ kind: 'circle', width: 44, height: 44, color: '#ffb020' }),
    Collider({ radius: 22 }),
    Body(),
    Sail({ size: 0.6 }),
  ])
  createNode(engine, [
    Transform({ x: 400, y: 300 }),
    Shape({ width: 50, height: 50, color: '#4a90ff' }),
    Collider({ width: 50, height: 50 }),
    Body(),
    Sail({ size: 0.8 }),
  ])
  for (const x of [-20, 660])
    createNode(engine, [Transform({ x, y: 180 }), Collider({ width: 40, height: 400 })])

  engine.addSystem('fixed-step', snowSystem, { name: 'snow', after: 'physics' })
  engine.addSystem('fixed-step', (engine) => {
    if (isKeyPressed(engine, 'SPACE')) {
      if (engine.hasPlugin('wind'))
        engine.uninstall('wind')
      else
        engine.use(windPlugin())
    }
    const { wind } = engine.context
    if (wind)
      wind.x = (Number(isKeyDown(engine, 'RIGHT')) - Number(isKeyDown(engine, 'LEFT'))) * 700
    engine.get(Text).data.text[label] = wind ? `Wind: ${wind.x}` : 'The plugin is removed'
  }, { name: 'controls', before: 'wind' })
}
