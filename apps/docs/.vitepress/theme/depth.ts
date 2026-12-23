import { ref } from 'vue'

const KEY = 'ineka-depth'

/** Whether the "In depth" notes are open when a page opens. */
export const isDeep = ref(false)

/** Not before the page is mounted: the server does not know it. */
export function readDepth(): void {
  try {
    isDeep.value = localStorage.getItem(KEY) === 'open'
  }
  catch { /* A browser that keeps nothing. */ }
}

export function setDepth(value: boolean): void {
  isDeep.value = value
  try {
    localStorage.setItem(KEY, value ? 'open' : 'closed')
  }
  catch { /* As above. */ }
}
