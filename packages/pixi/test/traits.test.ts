import type { NodeId } from '@ineka/engine'
import type { Application } from 'pixi.js'
import { addChild, addTrait, createNode, destroyNode, Engine, removeTrait, Transform } from '@ineka/engine'
import * as PIXI from 'pixi.js'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Display, getContainer, pixiPlugin, Render, Shape, Sprite, SpriteAnimation, Text, textureLoader } from '../src'

function createApp(): Application {
  const app = {
    stage: new PIXI.Container(),
    screen: { width: 800, height: 600 },
    ticker: new PIXI.Ticker(),
    render: vi.fn(),
  } as unknown as Application
  app.ticker.add(app.render, app)
  return app
}

function setup(initialCapacity?: number): { engine: Engine, app: Application, assets: Map<string, unknown>, frame: () => void } {
  const app = createApp()
  const engine = new Engine({ initialCapacity }).use(pixiPlugin({ app }))
  const assets = new Map<string, unknown>()
  engine.context.assets = assets
  let now = 0
  return { engine, app, assets, frame: () => engine.step(now += 100) }
}

function createTexture(width = 10, height = 10): PIXI.Texture {
  return new PIXI.Texture({ source: new PIXI.TextureSource({ width, height }) })
}

function createSheet(): PIXI.Spritesheet {
  const frame = { frame: { x: 0, y: 0, w: 10, h: 10 } }
  const sheet = new PIXI.Spritesheet(createTexture(40, 10), {
    frames: { run0: frame, run1: frame, run2: frame, jump0: frame, jump1: frame },
    animations: { run: ['run0', 'run1', 'run2'], jump: ['jump0', 'jump1'] },
    meta: { scale: '1' },
  })
  sheet.parseSync()
  return sheet
}

/** What a trait draws, in the container of its node. */
function getObject<T extends PIXI.Container>(engine: Engine, nodeId: NodeId, index = 0): T {
  return getContainer(engine, nodeId)!.children[index] as T
}

/** The children in the order they are drawn. */
function getDrawn(container: PIXI.Container): PIXI.Container[] {
  container.sortChildren()
  return [...container.children]
}

let warn: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

it('shows a texture once it is loaded, and warns once', () => {
  const { engine, assets, frame } = setup()
  const node = createNode(engine, [Sprite({ texture: 'hero' }), Transform({ x: 100, y: 50 })])
  frame()
  frame()
  expect(getObject(engine, node).visible).toBe(false)
  expect(engine.context.view!.getBounds(node)).toBeNull()
  expect(warn).toHaveBeenCalledTimes(1)

  assets.set('hero', createTexture(20, 10))
  frame()
  expect(engine.context.view!.getBounds(node)).toEqual({ x: 90, y: 45, width: 20, height: 10 })
})

it('finds textures loaded by PixiJS, after the ones of the assets', () => {
  const { engine, assets, frame } = setup()
  const [cached, named] = [createTexture(), createTexture()]
  PIXI.Cache.set('tree', cached)
  const node = createNode(engine, [Sprite({ texture: 'tree' })])
  frame()
  expect(getObject<PIXI.Sprite>(engine, node).texture).toBe(cached)

  assets.set('tree', named)
  const other = createNode(engine, [Sprite({ texture: 'tree' })])
  frame()
  expect(getObject<PIXI.Sprite>(engine, other).texture).toBe(named)
  PIXI.Cache.remove('tree')
})

it('hides a sprite whose texture is unloaded, and shows the next one', () => {
  const { engine, assets, frame } = setup()
  const texture = createTexture()
  assets.set('hero', texture)
  const node = createNode(engine, [Sprite({ texture: 'hero' })])
  frame()
  texture.destroy(true)
  frame()
  expect(getObject(engine, node).visible).toBe(false)
  assets.set('hero', createTexture())
  frame()
  expect(getObject(engine, node).visible).toBe(true)
})

it('updates a sprite when its fields change, and mirrors it in place', () => {
  const { engine, assets, frame } = setup()
  assets.set('hero', createTexture(20, 10))
  assets.set('villain', createTexture(40, 40))
  const node = createNode(engine, [Transform({ x: 100, y: 100 }), Sprite({ texture: 'hero', anchorX: 0 })])
  frame()
  const { data } = engine.get(Sprite)
  data.flipX[node] = 1
  data.tint[node] = '#ff0000'
  frame()
  const object = getObject<PIXI.Sprite>(engine, node)
  expect(object.tint).toBe(0xFF0000)
  expect(object.scale.x).toBe(-1)
  expect(engine.context.view!.getBounds(node)).toEqual({ x: 100, y: 95, width: 20, height: 10 })

  data.texture[node] = 'villain'
  frame()
  expect(engine.context.view!.getBounds(node)!.width).toBe(40)
})

it('only draws a shape again when it has changed', () => {
  const { engine, frame } = setup()
  const node = createNode(engine, [Transform({ x: 100, y: 100 }), Shape({ width: 50, height: 20, color: 'orange' })])
  frame()
  const clear = vi.spyOn(getObject<PIXI.Graphics>(engine, node), 'clear')
  engine.get(Transform).data.x[node] = 200
  frame()
  expect(clear).not.toHaveBeenCalled()
  expect(engine.context.view!.getBounds(node)).toEqual({ x: 175, y: 90, width: 50, height: 20 })

  engine.get(Shape).data.kind[node] = 'circle'
  engine.get(Shape).data.width[node] = 20
  frame()
  expect(clear).toHaveBeenCalledTimes(1)
  expect(engine.context.view!.getBounds(node)).toEqual({ x: 190, y: 90, width: 20, height: 20 })
})

it('survives a color that is being typed', () => {
  const { engine, app, frame } = setup()
  const node = createNode(engine, [Shape({ color: '#ff' })])
  frame()
  frame()
  expect(app.render).toHaveBeenCalledTimes(2)
  expect(warn).toHaveBeenCalledTimes(1)
  engine.get(Shape).data.color[node] = '#ff0000'
  frame()
  expect(warn).toHaveBeenCalledTimes(1)
})

it('updates a text', () => {
  const { engine, frame } = setup()
  const node = createNode(engine, [Text({ text: 'Score: 0', size: 32, color: 'red', align: 'left' })])
  frame()
  const object = getObject<PIXI.Text>(engine, node)
  expect(object.style.fontSize).toBe(32)
  engine.get(Text).data.text[node] = 'Score: 10'
  frame()
  expect(object.text).toBe('Score: 10')
})

it('draws several traits of a node in the same container, under its children', () => {
  const { engine, assets, frame } = setup()
  assets.set('icon', createTexture())
  const button = createNode(engine, [Text({ text: 'Play' }), Shape()])
  const shadow = createNode(engine, [Shape(), Display({ z: -1 })])
  const badge = createNode(engine, [Shape()])
  addChild(engine, button, badge)
  addChild(engine, button, shadow)
  frame()
  addTrait(engine, button, Sprite, { texture: 'icon' })
  frame()

  const container = getContainer(engine, button)!
  const drawn = getDrawn(container)
  expect(drawn[0]).toBe(getContainer(engine, shadow))
  expect(drawn.slice(1, 4).map(object => object.constructor)).toEqual([PIXI.Graphics, PIXI.Sprite, PIXI.Text])
  expect(drawn[4]).toBe(getContainer(engine, badge))
  // The size of the button, without the badge of its child.
  engine.get(Transform).data.x[badge] = 500
  removeTrait(engine, button, Text)
  frame()
  expect(engine.context.view!.getBounds(button)!.width).toBe(32)
})

it('keeps a container as long as something needs it', () => {
  const { engine, frame } = setup()
  const parent = createNode(engine, [Shape(), Display({ alpha: 0.5 })])
  const child = createNode(engine, [Shape()])
  addChild(engine, parent, child)
  frame()
  const container = getContainer(engine, parent)!
  expect(container.alpha).toBe(0.5)
  expect(getContainer(engine, child)!.parent).toBe(container)

  removeTrait(engine, parent, Shape)
  frame()
  expect(getContainer(engine, parent)).toBe(container)
  removeTrait(engine, parent, Display)
  frame()
  expect(container.destroyed).toBe(true)
  expect(engine.has(parent, Render)).toBe(false)
  expect(getContainer(engine, child)!.parent).toBe(engine.context.pixi!.world)
})

it('orders nodes by z, then by age', () => {
  const { engine, frame } = setup()
  const { world } = engine.context.pixi!
  const nodes = [2, 0, 1, 0].map(z => createNode(engine, [Shape(), Display({ z })]))
  const order = (): NodeId[] => getDrawn(world).map(object => nodes.find(node => getContainer(engine, node) === object)!)
  frame()
  expect(order()).toEqual([nodes[1], nodes[3], nodes[2], nodes[0]])
  engine.get(Display).data.z[nodes[1]] = 5
  frame()
  expect(order()).toEqual([nodes[3], nodes[2], nodes[0], nodes[1]])
  removeTrait(engine, nodes[1], Display)
  frame()
  expect(order().at(-1)).toBe(nodes[0])
})

it('draws the nodes of one frame in the order they were created, whatever they draw', () => {
  const { engine, assets, frame, app } = setup()
  assets.set('sky', createTexture())
  const container = new PIXI.Container()
  const createAll = (): NodeId[] => [
    createNode(engine, [Transform(), Sprite({ texture: 'sky' })]),
    createNode(engine, [Transform(), Text({ text: 'Score' })]),
    createNode(engine, [Transform(), Shape()]),
    createNode(engine, [Transform(), Render({ container })]),
    createNode(engine, [Transform(), Sprite({ texture: 'sky' }), Display()]),
  ]
  const getOrder = (nodes: NodeId[]): number[] => {
    const drawn = getDrawn(engine.context.pixi!.world)
    return nodes.map(node => drawn.indexOf(getContainer(engine, node)!))
  }
  // The first node leaves its number to the last one.
  destroyNode(engine, createNode(engine, [Transform(), Shape()]))
  const nodes = createAll()
  frame()
  expect(getOrder(nodes)).toEqual([0, 1, 2, 3, 4])

  // Also for the nodes that were there before the plugin.
  engine.uninstall('pixi')
  engine.use(pixiPlugin({ app }))
  frame()
  expect(getOrder(nodes)).toEqual([0, 1, 2, 3, 4])
})

it('gives the z of a graphics to the children drawn next to it, on the first frame', () => {
  const { engine, frame } = setup()
  const [body, hat, tree] = [new PIXI.Graphics(), new PIXI.Graphics(), new PIXI.Graphics()]
  const child = createNode(engine, [Transform(), Render({ container: hat })])
  const parent = createNode(engine, [Transform(), Render({ container: body }), Display({ z: 3 })])
  createNode(engine, [Transform(), Render({ container: tree }), Display({ z: 2 })])
  addChild(engine, parent, child)
  frame()
  expect(getDrawn(engine.context.pixi!.world)).toEqual([tree, body, hat])
})

it('leaves the z-index and the alpha of the game alone without Display', () => {
  const { engine, frame } = setup()
  const container = new PIXI.Container({ zIndex: 7, alpha: 0.3 })
  createNode(engine, [Transform(), Render({ container })])
  frame()
  expect([container.zIndex, container.alpha]).toEqual([7, 0.3])
})

it('converts positions and bounds as the camera sees them', () => {
  const { engine, app, frame } = setup()
  const view = engine.context.view!
  const node = createNode(engine, [Transform({ x: 1000, y: 500 }), Shape({ width: 20, height: 10 })])
  view.setCamera({ x: 1000, y: 500, zoom: 2, rotation: 0 })
  frame()
  expect(view.worldToView(1010, 500)).toMatchObject({ x: 420, y: 300 })
  expect(view.viewToWorld(420, 300)).toMatchObject({ x: 1010, y: 500 })
  expect(view.getBounds(node)).toEqual({ x: 380, y: 290, width: 40, height: 20 })

  // The camera turns to the right: the world turns to the left.
  view.setCamera({ x: 1000, y: 500, zoom: 1, rotation: Math.PI / 2 })
  const turned = view.worldToView(1010, 500)
  expect(turned.x).toBeCloseTo(400)
  expect(turned.y).toBeCloseTo(290)
  expect(view.getBounds(node)!.width).toBeCloseTo(10)

  // The view has another size: its center has moved.
  app.screen.width = 400
  frame()
  expect(view.worldToView(1000, 500)).toMatchObject({ x: 200, y: 300 })

  view.setCamera(null)
  expect(view.worldToView(3, 4)).toMatchObject({ x: 3, y: 4 })
})

it('keeps a fixed node and its children on screen, wherever they are in the graph', () => {
  const { engine, frame } = setup()
  const { world, overlay } = engine.context.pixi!
  const view = engine.context.view!
  view.setCamera({ x: 5000, y: 0, zoom: 3, rotation: 1 })
  const level = createNode(engine, [Transform({ x: 10 }), Shape()])
  const hud = createNode(engine, [Transform({ x: 100, y: 50 }), Display({ fixed: true })])
  const label = createNode(engine, [Transform({ x: 5 }), Shape({ width: 10, height: 10 })])
  addChild(engine, hud, label)
  addChild(engine, level, hud)
  frame()
  expect(getContainer(engine, hud)!.parent).toBe(overlay)
  expect(getContainer(engine, label)!.parent).toBe(getContainer(engine, hud))
  expect(view.getBounds(label)).toEqual({ x: 110, y: 45, width: 10, height: 10 })
  expect(view.getBounds(hud)).toBeNull()

  engine.get(Display).data.fixed[hud] = 0
  frame()
  expect(getContainer(engine, hud)!.parent).toBe(getContainer(engine, level))
  destroyNode(engine, level)
  expect([...world.children, ...overlay.children]).toEqual([])
})

it('gives no bounds to what is hidden', () => {
  const { engine, frame } = setup()
  const group = createNode(engine, [Display({ visible: false })])
  const child = createNode(engine, [Shape()])
  addChild(engine, group, child)
  frame()
  expect(engine.context.view!.getBounds(child)).toBeNull()
  engine.get(Display).data.visible[group] = 1
  frame()
  expect(engine.context.view!.getBounds(child)).not.toBeNull()
})

it('plays an animation, restarts it, and stops at the end when it does not loop', () => {
  const { engine, assets, frame } = setup()
  const sheet = createSheet()
  const node = createNode(engine, [SpriteAnimation({ sheet: 'hero', animation: 'run', fps: 10 }), Transform({ x: 7 })])
  expect(engine.get(Transform).data.x[node]).toBe(7)
  frame() // The first frame lasts no time.
  frame()
  assets.set('hero', sheet)
  const { data } = engine.get(SpriteAnimation)
  const shown = (): PIXI.Texture => getObject<PIXI.Sprite>(engine, node).texture
  frame()
  expect(shown()).toBe(sheet.textures.run1)
  frame()
  frame()
  expect(shown()).toBe(sheet.textures.run0)

  data.animation[node] = 'jump'
  data.loop[node] = 0
  frame()
  expect([data.frame[node], data.finished[node]]).toEqual([1, 0])
  frame()
  frame()
  expect([data.frame[node], data.finished[node]]).toEqual([1, 1])
  expect(shown()).toBe(sheet.textures.jump1)

  data.frame[node] = 0
  frame()
  expect([data.frame[node], data.finished[node]]).toEqual([1, 0])

  engine.pause()
  data.frame[node] = 0
  frame()
  expect(data.frame[node]).toBe(0)
})

it('tells which animations exist when one is not found', () => {
  const { engine, assets, frame } = setup()
  assets.set('hero', createSheet())
  createNode(engine, [SpriteAnimation({ sheet: 'hero', animation: 'fly' })])
  frame()
  frame()
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('run, jump'))
})

it('keeps the frame when the speed changes', () => {
  const { engine, assets, frame } = setup()
  assets.set('hero', createSheet())
  const node = createNode(engine, [SpriteAnimation({ sheet: 'hero', fps: 10 })])
  for (let i = 0; i < 4; i++)
    frame()
  const { data } = engine.get(SpriteAnimation)
  expect(data.frame[node]).toBe(3)
  data.fps[node] = 1
  frame()
  expect(data.frame[node]).toBe(3)
})

it('survives nodes created by the hundreds, destroyed and recycled', () => {
  const { engine, frame } = setup(4)
  const { world } = engine.context.pixi!
  const nodes = Array.from({ length: 100 }, (_, x) => createNode(engine, [Transform({ x }), Shape()]))
  frame()
  expect(world.children).toHaveLength(100)
  nodes.slice(0, 50).forEach(node => destroyNode(engine, node))
  expect(world.children).toHaveLength(50)
  const recycled = createNode(engine, [Transform({ x: 9 }), Text({ text: 'new' })])
  frame()
  expect(getObject(engine, recycled)).toBeInstanceOf(PIXI.Text)
  expect(getContainer(engine, recycled)!.x).toBe(9)
  expect(world.children).toHaveLength(51)
})

it('gives the container of a node before the first frame, and null without one', () => {
  const { engine, frame } = setup()
  const node = createNode(engine, [Shape()])
  const container = getContainer(engine, node)
  expect(container).toBeInstanceOf(PIXI.Container)
  frame()
  expect(getContainer(engine, node)).toBe(container)
  expect(getContainer(engine, createNode(engine, [Transform()]))).toBeNull()
  expect(getContainer(new Engine(), 0)).toBeNull()
})

it('puts everything back when it is removed, and can be installed again', () => {
  const { engine, app, frame } = setup()
  const own = new PIXI.Graphics()
  const kept = createNode(engine, [Transform(), Render({ container: own })])
  const node = createNode(engine, [Shape()])
  addChild(engine, node, kept)
  frame()
  const container = getContainer(engine, node)!
  expect(app.ticker.count).toBe(0)

  engine.uninstall('pixi')
  expect(app.stage.children).toEqual([])
  expect(app.ticker.count).toBe(1)
  expect(container.destroyed).toBe(true)
  expect(own.destroyed).toBe(false)
  expect(engine.context.view).toBeUndefined()
  expect(engine.systems.map(({ name }) => name)).toEqual(['transform'])
  removeTrait(engine, kept, Transform)
  addTrait(engine, kept, Transform)

  engine.use(pixiPlugin({ app }))
  frame()
  expect(own.parent).toBe(getContainer(engine, node))
  engine.destroy()
  expect(own.destroyed).toBe(true)
  expect(app.stage.children).toEqual([])
})

it('loads a file once for all its names, and unloads it with the last one', async () => {
  const texture = createTexture()
  vi.spyOn(PIXI.Assets, 'load').mockResolvedValue(texture as never)
  const unload = vi.spyOn(PIXI.Assets, 'unload').mockResolvedValue()
  expect(await textureLoader.load('hero.png')).toBe(texture)
  await textureLoader.load('hero.png')
  textureLoader.unload!(texture)
  expect(unload).not.toHaveBeenCalled()
  textureLoader.unload!(texture)
  expect(unload).toHaveBeenCalledExactlyOnceWith('hero.png')
})
