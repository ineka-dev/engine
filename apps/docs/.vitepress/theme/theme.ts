import { ref } from 'vue'

const KEY = 'ineka-theme'

/** What the script of the page has chosen before the first paint. */
export const isDark = ref(false)

export function readTheme(): void {
  isDark.value = document.documentElement.classList.contains('dark')
  // A game in a frame is a page of its own: it follows the page around it.
  addEventListener('storage', ({ key, newValue }) => key === KEY && show(newValue === 'dark'))
}

function show(isNextDark: boolean): void {
  const root = document.documentElement
  isDark.value = isNextDark
  root.classList.toggle('dark', isNextDark)
  root.dataset.theme = isNextDark ? 'dark' : 'light'
}

export function toggleTheme(): void {
  const root = document.documentElement
  // One repaint, without a transition on each element.
  root.setAttribute('data-fndn-theme-switching', '')
  show(!isDark.value)
  try {
    localStorage.setItem(KEY, isDark.value ? 'dark' : 'light')
  }
  catch { /* Storage can be refused. */ }
  requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute('data-fndn-theme-switching')))
}
