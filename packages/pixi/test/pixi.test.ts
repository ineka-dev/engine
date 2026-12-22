import type { Application } from 'pixi.js'
import { addChild, createNode, destroyNode, Engine, removeTrait, Transform } from '@ineka/engine'
import { Container, Graphics } from 'pixi.js'
import { expect, it, vi } from 'vitest'
import { pixiPlugin, Render } from '../src'

function setup(): { engine: Engine, stage: Container, world: Container, app: Application } {
  const stage = new Container()
  const app = {
    stage,
    screen: { width: 800, height: 600 },
    ticker: { remove: vi.fn() },
    render: vi.fn(),
  } as unknown as Application
  const engine = new Engine().use(pixiPlugin({ app }))
  return { engine, stage, world: engine.context.pixi!.world, app }
}

function globalX(container: Container): number {
  return Math.round(container.toGlobal({ x: 0, y: 0 }).x)
}

it('nests containers like their nodes, whenever Render is added', () => {
  const { engine, world } = setup()
  const [outer, inner] = [new Container(), new Container()]
  const parent = createNode(engine, [Transform({ x: 100 })])
  const child = createNode(engine, [Transform({ x: 5 }), Render({ container: inner })])
  addChild(engine, parent, child)
  engine.step(0)
  expect(inner.parent).toBe(world)
  expect(globalX(inner)).toBe(105)

  engine.get(Render).addNode(parent, { container: outer })
  engine.step(16)
  expect(inner.parent).toBe(outer)
  expect(globalX(inner)).toBe(105)

  engine.graph.removeChild(parent, child)
  engine.step(32)
  expect(inner.parent).toBe(world)
  expect(globalX(inner)).toBe(5)
})

it('applies a group that draws nothing between two containers', () => {
  const { engine } = setup()
  const [outer, inner] = [new Container(), new Container()]
  const top = createNode(engine, [Transform({ x: 100, scaleX: 2 }), Render({ container: outer })])
  const group = createNode(engine, [Transform({ x: 10 })])
  const leaf = createNode(engine, [Transform({ x: 1 }), Render({ container: inner })])
  addChild(engine, top, group)
  addChild(engine, group, leaf)
  engine.step(0)
  expect(inner.parent).toBe(outer)
  expect(globalX(inner)).toBe(122)
  expect(engine.get(Transform).data.worldX[leaf]).toBe(122)
})

it('destroys the container with the trait or the node', () => {
  const { engine, world } = setup()
  const containers = [new Container(), new Container()]
  const nodes = containers.map(container => createNode(engine, [Transform(), Render({ container })]))
  engine.step(0)
  expect(world.children).toHaveLength(2)
  removeTrait(engine, nodes[0], Render)
  destroyNode(engine, nodes[1])
  expect(world.children).toHaveLength(0)
  expect(containers.every(container => container.destroyed)).toBe(true)
})

it('leaves a container in the layer chosen by the game', () => {
  const { engine, stage } = setup()
  const layer = new Container()
  const container = new Container()
  stage.addChild(layer)
  layer.addChild(container)
  createNode(engine, [Transform({ x: 3 }), Render({ container })])
  engine.step(0)
  expect(container.parent).toBe(layer)
  expect(container.x).toBe(3)
})

it('draws the children of a graphics over it, without nesting them', () => {
  const { engine, world } = setup()
  const warn = vi.spyOn(console, 'warn')
  const [body, hat] = [new Graphics(), new Graphics()]
  // The child comes first: it must still end up on top.
  const child = createNode(engine, [Transform({ x: 5 }), Render({ container: hat })])
  const parent = createNode(engine, [Transform({ x: 100 }), Render({ container: body })])
  addChild(engine, parent, child)
  engine.step(0)
  engine.step(16)
  expect(world.children).toEqual([body, hat])
  expect(globalX(hat)).toBe(105)
  expect(warn).not.toHaveBeenCalled()
})

it('draws once per frame, after the systems, in place of the ticker', () => {
  const { engine, app } = setup()
  expect(app.ticker.remove).toHaveBeenCalledWith(app.render, app)
  engine.step(0)
  engine.step(16)
  expect(app.render).toHaveBeenCalledTimes(2)
})
