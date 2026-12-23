import type { Plugin } from '@ineka/engine'
import { GraphicsTimer } from '@ineka/engine'
import * as PIXI from 'pixi.js'
import { SpriteAnimation } from './animation'
import { fitCanvas } from './fit'
import { Stage } from './stage'
import { PixiView } from './view'

export interface PixiPluginOptions {
  /** The application, after its `init`. */
  app: PIXI.Application
  /**
   * Makes the canvas as big as it can be in the window or in an element, without changing its
   * proportions. The view keeps the size given to `app.init`: the game is the same on any screen.
   *
   * An element must have a size of its own, which does not come from the canvas.
   */
  fitTo?: HTMLElement | Window
}

/** Where to add PixiJS objects that are not nodes. */
export interface PixiContext {
  readonly app: PIXI.Application
  /** Holds the nodes. The camera moves it. */
  readonly world: PIXI.Container
  /** Over the world, and fixed on screen. */
  readonly overlay: PIXI.Container
}

declare module '@ineka/engine' {
  interface EngineContext {
    /** Set by `pixiPlugin`. */
    pixi?: PixiContext
  }
}

/**
 * A Plugin that provisions PIXI rendering.
 * It draws the nodes that have a `Sprite`, a `Shape`, a `Text` or a PixiJS object of your own in
 * `Render`, where their Transform says, and draws children over their parent.
 *
 * Containers are nested like their nodes, so that the alpha, mask and filters of a `PIXI.Container`
 * apply to its children. Sprites, graphics and texts cannot have children in PixiJS: when `Render`
 * holds one of them, the children of its node follow it, but are drawn next to it.
 *
 * A container is destroyed when its node is destroyed or loses its Render trait.
 * A container that you add to a parent yourself stays there, for example in a layer of the stage.
 *
 * The plugin draws at the end of each frame of the engine, in place of the ticker of the application.
 *
 * @example
 * ```ts
 * const app = new PIXI.Application()
 * await app.init({ width: 800, height: 600 })
 * document.body.appendChild(app.canvas)
 *
 * engine.use(pixiPlugin({ app, fitTo: window }))
 * ```
 */
export function pixiPlugin({ app, fitTo }: PixiPluginOptions): Plugin {
  return {
    id: 'pixi',
    install(engine) {
      const stage = new Stage(engine, app.stage)
      const fit = fitTo && typeof window !== 'undefined' ? fitCanvas(app, fitTo) : null
      const view = new PixiView(engine, app, stage, fit)
      const timer = new GraphicsTimer(engine, () => (app.renderer as Partial<PIXI.WebGLRenderer>).gl)

      // The ticker draws before the engine has moved anything: each frame would show the previous one.
      const listenerCount = app.ticker.count
      app.ticker.remove(app.render, app)
      const wasDrawing = app.ticker.count < listenerCount

      // Animations follow the time of the game: they stop with it.
      engine.addSystem('step', (_, delta) => stage.animations.advance(delta), { name: SpriteAnimation.name })
      engine.addSystem('render', () => {
        fit?.update()
        stage.update()
        view.applyCamera()
        timer.measureFrame(() => app.render())
      }, { name: 'pixi' })

      engine.context.view = view
      engine.context.pixi = { app, world: stage.world, overlay: stage.overlay }

      return () => {
        delete engine.context.view
        delete engine.context.pixi
        timer.dispose()
        stage.destroy()
        fit?.destroy()
        // It is null once the application is destroyed.
        if (wasDrawing)
          app.ticker?.add(app.render, app, PIXI.UPDATE_PRIORITY.LOW)
      }
    },
  }
}
