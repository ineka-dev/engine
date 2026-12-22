import type { Engine, Plugin } from '@ineka/engine'
import type { KeyName } from './keys'
import { findSimilarName, InputState } from '@ineka/engine'
import { KEYS } from './keys'

export { KEYS } from './keys'
export type { KeyName } from './keys'

declare module '@ineka/engine' {
  interface EngineContext {
    /** The keyboard, by `KeyboardEvent.code`. */
    keyboard?: InputState<string>
  }
}

export interface KeyboardPluginOptions {
  /**
   * The keys that must not act on the page: `true` for the ones that scroll it (the arrows and Space),
   * or a list of keys. Shortcuts with Ctrl, Alt or Cmd still work, and so do form fields.
   * @default false
   */
  preventDefault?: boolean | readonly KeyName[]
}

const SCROLL_KEYS: readonly KeyName[] = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE']
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta']

/**
 * A Plugin that reads the keyboard.
 *
 * Keys typed in a form field or in an editable element are ignored. When the page loses the focus,
 * every key is released. The keyboard is also in `engine.inputs`, where the controls are the
 * values of {@link KEYS}.
 *
 * @example
 * ```ts
 * engine.use(keyboardPlugin({ preventDefault: true }))
 * ```
 */
export function keyboardPlugin({ preventDefault = false }: KeyboardPluginOptions = {}): Plugin {
  return {
    id: 'keyboard',
    install(engine) {
      const keyboard = new InputState<string>(engine, { name: 'keyboard' })
      /** What is held according to the events, which the systems only see on the next frame. */
      const held = new Set<string>()
      const seen = new Set<string>()
      const checked = new Set<string>()

      const preventedKeys = Array.isArray(preventDefault) ? preventDefault as readonly KeyName[] : preventDefault ? SCROLL_KEYS : []
      const prevented = new Set<string>(preventedKeys.map(key => KEYS[key]))

      function press(code: string): void {
        held.add(code)
        seen.add(code)
        keyboard.press(code)
        const modifier = getModifier(code)
        if (modifier)
          keyboard.press(modifier)
      }

      function release(code: string): void {
        held.delete(code)
        keyboard.release(code)
        const modifier = getModifier(code)
        if (modifier && !held.has(`${modifier}Left`) && !held.has(`${modifier}Right`))
          keyboard.release(modifier)
      }

      function releaseAll(): void {
        held.clear()
        keyboard.releaseAll()
      }

      /** Windows does not say that a Shift key went up while the other one is held. */
      function releaseLostShift(event: KeyboardEvent): void {
        if (event.shiftKey === false) {
          release('ShiftLeft')
          release('ShiftRight')
        }
      }

      function onKeyDown(event: KeyboardEvent): void {
        // Virtual keyboards and form autofill send events without a code.
        if (!event.code || isTyping(event))
          return
        if (prevented.has(event.code) && !event.ctrlKey && !event.altKey && !event.metaKey)
          event.preventDefault()
        releaseLostShift(event)
        // A key held since before the focus was lost still repeats: it was not pressed again.
        if (!event.repeat)
          press(event.code)
      }

      function onKeyUp(event: KeyboardEvent): void {
        if (!event.code)
          return
        releaseLostShift(event)
        release(event.code)
        // macOS does not say that a key went up while Cmd is held.
        if (getModifier(event.code) === 'Meta') {
          for (const code of [...held]) {
            if (!getModifier(code))
              release(code)
          }
        }
      }

      function check(code: string): string {
        if (checked.has(code))
          return code
        checked.add(code)
        const codes: string[] = Object.values(KEYS)
        // Some keyboards have keys that are not in the list.
        const meant = codes.includes(code) ? undefined : code in KEYS ? KEYS[code as KeyName] : findSimilarName(code, codes)
        if (meant)
          console.warn(`The keyboard has no control "${code}": use "${meant}"`)
        return code
      }

      engine.context.keyboard = keyboard
      engine.inputs.set('keyboard', {
        isDown: code => keyboard.isDown(check(code)),
        isPressed: code => keyboard.isPressed(check(code)),
        isReleased: code => keyboard.isReleased(check(code)),
        getValue: code => keyboard.isDown(check(code)) ? 1 : 0,
        getActive: () => [...seen].filter(code => keyboard.isDown(code)),
        simulate: (code, value) => value ? press(check(code)) : release(check(code)),
      })

      const listeners = new AbortController()
      if (typeof window !== 'undefined') {
        const { signal } = listeners
        window.addEventListener('keydown', onKeyDown, { signal })
        window.addEventListener('keyup', onKeyUp, { signal })
        // Without focus, the page never hears that a key went up.
        window.addEventListener('blur', releaseAll, { signal })
      }

      return () => {
        listeners.abort()
        engine.inputs.delete('keyboard')
        delete engine.context.keyboard
      }
    },
  }
}

/** `Shift` for `ShiftLeft` and `ShiftRight`, and nothing for a key that is not a modifier. */
function getModifier(code: string): string | undefined {
  return MODIFIERS.find(modifier => code === `${modifier}Left` || code === `${modifier}Right`)
}

function isTyping(event: KeyboardEvent): boolean {
  // The target of the event is the host of the shadow DOM, not the field inside it.
  const target = event.composedPath()[0] as Partial<HTMLElement> | undefined
  return !!target?.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/i.test(target?.tagName ?? '')
}

// Helpers

/**
 * Checks if a keyboard key is currently held down.
 *
 * @example
 * ```ts
 * if (isKeyDown(engine, 'SPACE')) { ... }
 * ```
 */
export function isKeyDown(engine: Engine, key: KeyName): boolean {
  return engine.context.keyboard?.isDown(KEYS[key]) ?? false
}

/**
 * Checks if a keyboard key was just pressed.
 * A press is seen once by `fixed-step` systems and once by the other ones, at any frame rate.
 *
 * @example
 * ```ts
 * if (isKeyPressed(engine, 'ENTER')) { ... }
 * ```
 */
export function isKeyPressed(engine: Engine, key: KeyName): boolean {
  return engine.context.keyboard?.isPressed(KEYS[key]) ?? false
}

/**
 * Checks if a keyboard key was just released.
 */
export function isKeyReleased(engine: Engine, key: KeyName): boolean {
  return engine.context.keyboard?.isReleased(KEYS[key]) ?? false
}
