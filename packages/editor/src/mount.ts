import type { Engine } from '@ineka/engine'
import type { LogCapture } from './lib/logs'
import type { EditorOptions } from './options'
import { createApp } from 'vue'
import Editor from './components/Editor.vue'
import { isHotkey } from './components/ui/search/search.logic'
import { createSession, SESSION } from './session'
import css from './styles.css?inline'

/** Events that would reach the game when they are meant for the editor. */
const PRIVATE_EVENTS = [
  'keydown',
  'keypress',
  'pointerdown',
  'pointerup',
  'pointermove',
  'mousedown',
  'mouseup',
  'mousemove',
  'click',
  'dblclick',
  'contextmenu',
  'wheel',
  'touchstart',
  'touchmove',
  'touchend',
] as const

/** Puts the editor over the page, in a shadow root: neither style sheet affects the other. */
export function mountEditor(engine: Engine, options: EditorOptions, logs: LogCapture): () => void {
  const host = document.createElement('ineka-editor')
  // Over anything the game may show.
  Object.assign(host.style, { position: 'fixed', inset: '0', zIndex: '2147483000', pointerEvents: 'none' })
  const shadow = host.attachShadow({ mode: 'open' })
  const removeStyles = adoptStyles(shadow)

  const root = document.createElement('div')
  root.className = 'ineka-editor'
  root.dataset.theme = 'dark'
  // The editor is in English, whatever the page is in.
  root.lang = 'en'
  root.dir = 'ltr'
  const container = document.createElement('div')
  const portal = document.createElement('div')
  portal.className = 'editor-portal'
  root.append(container, portal)
  shadow.append(root)
  document.body.append(host)

  // The fndn/ui components note the kind of input in use on <html>, out of reach of our styles.
  const mirrorModality = (): void => {
    const { fndnInput, fndnFocusInput } = document.documentElement.dataset
    Object.assign(root.dataset, { fndnInput: fndnInput ?? '', fndnFocusInput: fndnFocusInput ?? '' })
  }
  const modality = new MutationObserver(mirrorModality)
  modality.observe(document.documentElement, { attributeFilter: ['data-fndn-input', 'data-fndn-focus-input'] })

  const session = createSession(engine, options, logs.store)
  const hotkey = options.hotkey ?? 'F2'
  const paletteHotkey = options.paletteHotkey ?? 'k'
  const controller = new AbortController()

  window.addEventListener('keydown', (event) => {
    const isPalette = paletteHotkey !== false && isHotkey(event, paletteHotkey)
    if (!isPalette && event.key !== hotkey)
      return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.repeat)
      return
    if (isPalette)
      session.isPaletteOpen.value = !session.isPaletteOpen.value
    else
      session.settings.isOpen = !session.settings.isOpen
  }, { capture: true, signal: controller.signal })

  // Stopped at the document, and not before: that is where the components listen to a drag.
  // `keyup` is let through, so that a key held while the focus moves here does not stay down.
  for (const type of PRIVATE_EVENTS) {
    document.addEventListener(type, (event) => {
      if (event.composedPath().includes(host))
        event.stopPropagation()
    }, { signal: controller.signal, passive: true })
  }

  const app = createApp(Editor, { shadow, hotkey, paletteHotkey })
  app.provide(SESSION, session)
  app.config.globalProperties.$editorPortal = portal
  app.mount(container)

  return () => {
    controller.abort()
    session.dispose()
    app.unmount()
    modality.disconnect()
    removeStyles()
    host.remove()
  }
}

/** Fonts and registered properties only work from the document: they are added there. */
function adoptStyles(shadow: ShadowRoot): () => void {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  shadow.adoptedStyleSheets = [sheet]

  const shared = new CSSStyleSheet()
  const rules = [...sheet.cssRules].filter(rule => rule instanceof CSSFontFaceRule || rule instanceof CSSPropertyRule)
  shared.replaceSync(rules.map(rule => rule.cssText).join('\n'))
  document.adoptedStyleSheets.push(shared)
  return () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(other => other !== shared)
  }
}
