/** Says that the game waits for an agent, and lets the developer take it back: it would look broken otherwise. */
export function createBadge(onPlay: () => void): { show: (isShown: boolean) => void } {
  let host: HTMLElement | null = null
  return {
    show(isShown) {
      if (isShown === Boolean(host))
        return
      if (!isShown) {
        host!.remove()
        host = null
        return
      }
      host = document.createElement('ineka-agent')
      const button = document.createElement('button')
      button.textContent = 'An agent holds the game. Play'
      const style = document.createElement('style')
      style.textContent = `
        button {
          position: fixed; z-index: 2147482999; inset-block-start: 12px; inset-inline-start: 50%; translate: -50% 0;
          padding: 6px 14px; border: 1px solid #ffffff26; border-radius: 999px; background: #18181bf2; color: #fafafa;
          font: 500 13px/20px system-ui, sans-serif; cursor: pointer;
        }
        button:focus-visible { outline: 2px solid #fafafa; outline-offset: 2px; }
        @media (hover: hover) and (pointer: fine) { button:hover { background: #27272a; } }
      `
      button.addEventListener('click', onPlay)
      host.attachShadow({ mode: 'open' }).append(style, button)
      document.body.append(host)
    },
  }
}
