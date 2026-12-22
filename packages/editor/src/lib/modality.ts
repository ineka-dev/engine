const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'])

/**
 * Notes the last kind of input on the root of the editor, where the styles of the fndn/ui components read it.
 * Returns a function that stops it.
 *
 * It takes the place of their own `trackModality`, which the build leaves out: that one writes on `<html>`,
 * out of reach of the shadow root, and never stops listening to the page.
 */
export function trackModality(root: HTMLElement): () => void {
  const controller = new AbortController()
  const { signal } = controller
  // `fndnFocusInput` is the last one that can move the focus: a pointer that only moves cannot.
  const set = (name: 'fndnInput' | 'fndnFocusInput', value: 'keyboard' | 'pointer'): void => {
    if (root.dataset[name] !== value)
      root.dataset[name] = value
  }

  document.addEventListener('keydown', ({ key }) => {
    if (MODIFIERS.has(key))
      return
    set('fndnInput', 'keyboard')
    set('fndnFocusInput', 'keyboard')
  }, { capture: true, signal })
  document.addEventListener('pointerdown', () => {
    set('fndnInput', 'pointer')
    set('fndnFocusInput', 'pointer')
  }, { capture: true, passive: true, signal })
  document.addEventListener('pointermove', () => set('fndnInput', 'pointer'), { capture: true, passive: true, signal })
  return () => controller.abort()
}
