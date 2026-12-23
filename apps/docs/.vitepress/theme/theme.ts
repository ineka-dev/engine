import { ref } from 'vue'

const KEY = 'ineka-theme'

/** What the script of the page has chosen before the first paint. */
export const isDark = ref(false)

export function readTheme(): void {
  isDark.value = document.documentElement.classList.contains('dark')
}

export function toggleTheme(): void {
  const root = document.documentElement
  isDark.value = !isDark.value
  // One repaint, without a transition on each element.
  root.setAttribute('data-fndn-theme-switching', '')
  root.classList.toggle('dark', isDark.value)
  root.dataset.theme = isDark.value ? 'dark' : 'light'
  try {
    localStorage.setItem(KEY, isDark.value ? 'dark' : 'light')
  }
  catch { /* Storage can be refused. */ }
  requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute('data-fndn-theme-switching')))
}
