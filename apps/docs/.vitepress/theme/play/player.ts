import type { Engine, Plugin } from '@ineka/engine'

export type Setup = (engine: Engine) => void | Promise<void>

export interface Game {
  setup: Setup
  /** Drawn by `@ineka/three`, and not by `@ineka/pixi`. */
  is3D?: boolean
}

export interface Player {
  /** Replaces the game that runs. */
  run: (game: Game) => Promise<void>
  openEditor: () => Promise<void>
}

interface PlayerOptions {
  hasEditor?: boolean
  onError: (error: unknown) => void
}

/** What draws a game, with the plugin to install for each one. */
interface Screen {
  canvas: HTMLCanvasElement
  createPlugin: () => Plugin
}

/** It is the `main.ts` of the guide "Installation". */
async function createScreen(stage: HTMLElement): Promise<Screen> {
  const [PIXI, { pixiPlugin }] = await Promise.all([import('pixi.js'), import('@ineka/pixi')])
  const app = new PIXI.Application()
  // The page shows through, in the theme of the reader.
  await app.init({ width: 640, height: 360, backgroundAlpha: 0, antialias: true })
  await document.fonts.load('16px Inter')
  return { canvas: app.canvas, createPlugin: () => pixiPlugin({ app, fitTo: stage }) }
}

/** It is the `main.ts` of the guide "3D". */
async function createScreen3D(stage: HTMLElement): Promise<Screen> {
  const [THREE, { threePlugin }] = await Promise.all([import('three'), import('@ineka/three')])
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.shadowMap.enabled = true
  return {
    canvas: renderer.domElement,
    createPlugin() {
      const scene = new THREE.Scene()
      const sun = new THREE.DirectionalLight('#ffffff', 2.5)
      sun.position.set(-6, 12, 4)
      sun.castShadow = true
      Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 })
      sun.shadow.mapSize.set(2048, 2048)
      scene.add(sun, new THREE.HemisphereLight('#ffffff', '#b9bcc3', 1.6))
      const camera = new THREE.PerspectiveCamera(40, 1, 1, 100)
      camera.position.set(0, 17, 11)
      camera.lookAt(0, 0, 0)
      return threePlugin({ renderer, scene, camera, fitTo: stage })
    },
  }
}

/** Plays one game after another in the same place. */
export async function createPlayer(stage: HTMLElement, { hasEditor = false, onError }: PlayerOptions): Promise<Player> {
  const { Engine } = await import('@ineka/engine')
  let screen: Promise<Screen> | undefined
  let screen3D: Promise<Screen> | undefined

  let engine: Engine | null = null
  let isEditorOpen = false
  let isVisible = true
  let isPausedHere = false
  let current = 0

  const openEditor = async (): Promise<void> => {
    if (isEditorOpen || !engine)
      return
    isEditorOpen = true
    // The editor is big: it is loaded when somebody wants it.
    const { editorPlugin } = await import('@ineka/editor/always')
    engine.use(editorPlugin({ open: true }))
  }

  /** A game out of sight does not use the processor. */
  const updatePause = (): void => {
    if (!engine)
      return
    if (!isVisible && !engine.isPaused) {
      engine.pause()
      isPausedHere = true
    }
    else if (isVisible && isPausedHere) {
      engine.resume()
      isPausedHere = false
    }
  }
  new IntersectionObserver(([{ isIntersecting }]) => {
    isVisible = isIntersecting
    updatePause()
  }).observe(stage)

  return {
    openEditor,
    async run({ setup, is3D = false }) {
      const id = ++current
      const { canvas, createPlugin } = await (is3D ? screen3D ??= createScreen3D(stage) : screen ??= createScreen(stage))
      if (id !== current)
        return
      engine?.destroy()
      if (canvas.parentNode !== stage)
        stage.replaceChildren(canvas)
      isEditorOpen = isPausedHere = false
      const next = engine = new Engine()
      next.on('error', onError)
      next.use(createPlugin())
      await setup(next)
      // Another game has started while this one was loading.
      if (id !== current)
        return next.destroy()
      // After the plugins of the game, so that it knows their debug layers.
      if (hasEditor)
        await openEditor()
      next.run()
      updatePause()
    },
  }
}
