import type { Plugin } from '@ineka/engine'
import type { AdaptiveScale } from './adaptive-scale'
import type { ViewSize } from './fit'
import type { CopiesOptions } from './pool'
import { GraphicsTimer } from '@ineka/engine'
import * as THREE from 'three'
import { CanvasFit } from './fit'
import { getInstancePools } from './instances'
import { WorldMatrices } from './matrices'
import { Models } from './models'
import { ObjectsBefore } from './objects'
import { DrawTracer } from './trace'
import { setThreeView, ThreeView } from './view'

/** What the plugin needs from a renderer: `WebGLRenderer` and `WebGPURenderer` have it. */
export type ThreeRenderer = Pick<THREE.WebGLRenderer, 'domElement' | 'getPixelRatio' | 'getSize' | 'setPixelRatio' | 'setSize'>
  & { render: (scene: THREE.Object3D, camera: THREE.Camera) => unknown }

export interface ThreeContext<R extends ThreeRenderer = ThreeRenderer> {
  readonly renderer: R
  readonly scene: THREE.Scene
  /** The one that draws, and that the pointer looks through. It can be replaced at any time. */
  camera: THREE.Camera
  /** Lower it to draw fewer pixels, for example when the game is too slow. Only used with `fitTo`. */
  maxPixelRatio: number
  /** The one of the `adaptive` option: its `scale` says how large the picture is now. */
  readonly adaptive: AdaptiveScale | null
  /**
   * Draws a part of a frame in `render`, and gives it a name: the Performance window of the editor
   * then shows how long the graphics card works on it. It only draws when nobody measures.
   */
  readonly measure: (pass: string, draw: () => void) => void
  /**
   * Draws a part of a frame in `render` for another camera than the one of the game: the copies that
   * `cull` leaves out are there too, and they can have simpler `levels`.
   *
   * @example
   * ```ts
   * measure('mirror', () => withCopies({ simpler: 1 }, () => renderer.render(scene, mirrorCamera)))
   * measure('shadows', () => withCopies({ level: Infinity }, () => renderer.render(scene, lightCamera)))
   * ```
   */
  readonly withCopies: (options: CopiesOptions, draw: () => void) => void
  /**
   * Gets the `matrixWorld` that an object of the scene had in the last frame, for a shader that needs
   * its movement. It is the present one for an object that was not there. For the copies, use the
   * `before` option of `defineInstances`.
   *
   * The first call only starts to keep them: call it in each frame. It knows nothing of the bones and
   * of the morph targets.
   *
   * @example
   * ```ts
   * velocity.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
   *   velocity.uniforms.matrixBefore.value = three.getMatrixBefore(object)
   *   velocity.uniformsNeedUpdate = true
   * }
   * ```
   */
  readonly getMatrixBefore: (object: THREE.Object3D) => THREE.Matrix4
}

export interface ThreePluginOptions<R extends ThreeRenderer = ThreeRenderer> {
  renderer: R
  scene: THREE.Scene
  camera: THREE.Camera
  /**
   * Makes the canvas fill the window or an element, and follow its size. The proportions of the
   * camera follow too: a wider window shows more on the sides.
   *
   * An element must have a size of its own, which does not come from the canvas.
   */
  fitTo?: HTMLElement | Window
  /**
   * How many pixels are drawn at most for each one of the page, in both directions. Screens can ask
   * for 3 or 4, which is a lot of work for little to see. Only used with `fitTo`.
   * @default 2
   */
  maxPixelRatio?: number
  /**
   * Draws fewer pixels while the graphics card is late, and more again when it has time. The canvas
   * keeps its size on the page, and `maxPixelRatio` stays the most. Needs `fitTo`.
   *
   * To scale only a part of your own pipeline, call its `watch` instead of giving it to the plugin.
   *
   * @example
   * ```ts
   * threePlugin({ renderer, scene, camera, fitTo: window, adaptive: new AdaptiveScale() })
   * ```
   */
  adaptive?: AdaptiveScale
  /** Called before the first frame, and before each frame that has another size. */
  onResize?: (size: ViewSize) => void
  /**
   * Draws a frame, in place of `renderer.render(scene, camera)`: for several passes, or an
   * `EffectComposer`.
   *
   * The world matrices of the scene are already computed, and are not computed again for each pass:
   * call `updateMatrixWorld` on an object that you move between two passes.
   *
   * Put each pass in `three.measure` to see what it costs.
   *
   * @param delta The time since the last frame, in seconds.
   */
  render?: (delta: number, three: ThreeContext<R>) => void
}

declare module '@ineka/engine' {
  interface EngineContext {
    /** Set by `threePlugin`. */
    three?: ThreeContext
  }
}

/**
 * A Plugin that draws the nodes with three.js: the ones that have a `Model` or an `Instance`, where
 * their `Transform` and their `Transform3D` say.
 *
 * The rules of the game stay flat, seen from above, so the collision, pointer and camera packages
 * work as they do in 2D. What you add to the scene yourself is left alone.
 *
 * The plugin draws at the end of each frame of the engine. To move the camera, add a system to the
 * `render` phase with `before: 'three'`.
 *
 * @example
 * ```ts
 * const renderer = new THREE.WebGLRenderer({ antialias: true })
 * document.body.appendChild(renderer.domElement)
 * const camera = new THREE.PerspectiveCamera(40, 1, 1, 500)
 * camera.position.set(0, 60, 40)
 * camera.lookAt(0, 0, 0)
 *
 * engine.use(threePlugin({ renderer, scene: new THREE.Scene(), camera, fitTo: window }))
 * ```
 */
export function threePlugin<R extends ThreeRenderer>({ renderer, scene, camera, fitTo, maxPixelRatio = 2, adaptive, onResize, render }: ThreePluginOptions<R>): Plugin {
  if (adaptive && !fitTo)
    throw new Error('The adaptive option of threePlugin changes the pixels of the canvas that follows fitTo: set fitTo too, or call the watch method of the AdaptiveScale to scale your own pipeline')
  return {
    id: 'three',
    install(engine) {
      const timer = new GraphicsTimer(engine, () => (renderer as Partial<THREE.WebGLRenderer>).getContext?.())
      const pools = getInstancePools(engine)
      const objects = new ObjectsBefore()
      const three: ThreeContext<R> = {
        renderer,
        scene,
        camera,
        maxPixelRatio,
        adaptive: adaptive ?? null,
        measure: (pass, draw) => timer.measurePass(pass, draw),
        withCopies: (options, draw) => pools.withCopies(options, draw),
        getMatrixBefore: object => objects.getMatrix(object),
      }
      const matrices = new WorldMatrices(engine)
      const models = new Models(engine, scene)
      pools.setScene(scene)
      // The canvas changes just before the next drawing, which `fit` takes care of.
      three.adaptive?.watch(engine, () => {})
      const fit = fitTo && typeof window !== 'undefined' ? new CanvasFit(three, fitTo) : null
      const view = new ThreeView(engine, three, models, pools, matrices, new DrawTracer(engine, three, models, timer))

      const size = new THREE.Vector2()
      let shown: ViewSize = { width: 0, height: 0, pixelRatio: 0 }
      const updateSize = (): void => {
        fit?.update()
        renderer.getSize(size)
        view.width = size.x
        view.height = size.y
      }
      // The game can need the view before the first frame.
      updateSize()

      engine.addSystem('render', (_, delta) => {
        updateSize()
        const next: ViewSize = { width: view.width, height: view.height, pixelRatio: renderer.getPixelRatio() }
        if (next.width !== shown.width || next.height !== shown.height || next.pixelRatio !== shown.pixelRatio)
          onResize?.(shown = next)

        matrices.begin(pools.keepsLast)
        models.update()
        // Before the instances, which have a level that depends on it.
        view.applyCamera()
        pools.update(matrices, three.camera)

        // Once, and not for each pass.
        scene.updateMatrixWorld()
        const { matrixWorldAutoUpdate } = scene
        scene.matrixWorldAutoUpdate = false
        try {
          timer.measureFrame(() => {
            if (render)
              render(delta, three)
            else
              renderer.render(scene, three.camera)
          })
        }
        finally {
          scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate
          objects.keep(scene)
        }
      }, { name: 'three' })

      engine.context.view = view
      engine.context.three = three
      setThreeView(engine, view)

      return () => {
        view.setCamera(null)
        // Another renderer may have taken its place.
        if (engine.context.view === view)
          delete engine.context.view
        delete engine.context.three
        setThreeView(engine, null)
        timer.dispose()
        models.destroy()
        pools.setScene(null)
        fit?.destroy()
      }
    },
  }
}
