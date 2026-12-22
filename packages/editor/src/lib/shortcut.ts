const isApple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

/** How a shortcut is written on this computer: "Ctrl K". */
export function getShortcut(key: string | false): string | undefined {
  return key ? `${isApple ? '⌘' : 'Ctrl '}${key.toUpperCase()}` : undefined
}
