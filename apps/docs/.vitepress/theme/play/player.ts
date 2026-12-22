import type { Engine } from '@ineka/engine'

export type Setup = (engine: Engine) => void | Promise<void>

export interface Player {
  /** Replaces the game that runs. */
  run: (setup: Setup) => Promise<void>
  openEditor: () => Promise<void>
}

interface PlayerOptions {
  hasEditor?: boolean
  onError: (error: unknown) => void
}

/** It is the `main.ts` of the guide "Installation", for one game after another in the same canvas. */
export async function createPlayer(stage: HTMLElement, { hasEditor = false, onError }: PlayerOptions): Promise<Player> {
  const [PIXI, { Engine }, { pixiPlugin }] = await Promise.all([import('pixi.js'), import('@ineka/engine'), import('@ineka/pixi')])
  const app = new PIXI.Application()
  await app.init({ width: 640, height: 360, backgroundColor: '#f4f5f7', antialias: true })
  stage.appendChild(app.canvas)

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
    async run(setup) {
      const id = ++current
      engine?.destroy()
      isEditorOpen = isPausedHere = false
      const next = engine = new Engine()
      next.on('error', onError)
      next.use(pixiPlugin({ app, fitTo: stage }))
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
