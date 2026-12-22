type Codes<Prefix extends string, Name extends string, CodePrefix extends string>
  = { readonly [K in Name as `${Prefix}${K}`]: `${CodePrefix}${K}` }

/** Names the keys that only differ by a letter or a number, which keeps the list short. */
function codes<P extends string, N extends string, C extends string>(prefix: P, names: readonly N[], codePrefix: C): Codes<P, N, C> {
  return Object.fromEntries(names.map(name => [prefix + name, codePrefix + name])) as Codes<P, N, C>
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'] as const
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const FUNCTIONS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const

/**
 * The names of the keys, with their `KeyboardEvent.code`.
 *
 * A name is a place on the keyboard, not what is printed there: `W` is above `S` on every keyboard,
 * even where that key writes a Z. The names are the ones of a US keyboard.
 */
export const KEYS = {
  ...codes('', LETTERS, 'Key'),
  ...codes('', DIGITS, 'Digit'),
  ...codes('F', FUNCTIONS, 'F'),
  ...codes('NUMPAD_', DIGITS, 'Numpad'),
  NUMPAD_ADD: 'NumpadAdd',
  NUMPAD_SUBTRACT: 'NumpadSubtract',
  NUMPAD_MULTIPLY: 'NumpadMultiply',
  NUMPAD_DIVIDE: 'NumpadDivide',
  NUMPAD_DECIMAL: 'NumpadDecimal',
  NUMPAD_ENTER: 'NumpadEnter',

  UP: 'ArrowUp',
  DOWN: 'ArrowDown',
  LEFT: 'ArrowLeft',
  RIGHT: 'ArrowRight',

  SPACE: 'Space',
  ENTER: 'Enter',
  ESCAPE: 'Escape',
  TAB: 'Tab',
  BACKSPACE: 'Backspace',
  DELETE: 'Delete',
  INSERT: 'Insert',
  HOME: 'Home',
  END: 'End',
  PAGE_UP: 'PageUp',
  PAGE_DOWN: 'PageDown',
  CAPS_LOCK: 'CapsLock',

  /** Either Shift key. The same goes for `CONTROL`, `ALT` and `META`. */
  SHIFT: 'Shift',
  SHIFT_LEFT: 'ShiftLeft',
  SHIFT_RIGHT: 'ShiftRight',
  CONTROL: 'Control',
  CONTROL_LEFT: 'ControlLeft',
  CONTROL_RIGHT: 'ControlRight',
  ALT: 'Alt',
  ALT_LEFT: 'AltLeft',
  ALT_RIGHT: 'AltRight',
  META: 'Meta',
  META_LEFT: 'MetaLeft',
  META_RIGHT: 'MetaRight',

  MINUS: 'Minus',
  EQUAL: 'Equal',
  BRACKET_LEFT: 'BracketLeft',
  BRACKET_RIGHT: 'BracketRight',
  BACKSLASH: 'Backslash',
  SEMICOLON: 'Semicolon',
  QUOTE: 'Quote',
  BACKQUOTE: 'Backquote',
  COMMA: 'Comma',
  PERIOD: 'Period',
  SLASH: 'Slash',
  /** The key between the left Shift and Z, which US keyboards do not have. */
  INTL_BACKSLASH: 'IntlBackslash',
} as const

/**
 * The name of a key, such as `W`, `1`, `SPACE` or `NUMPAD_0`.
 *
 * Written as text because TypeScript turns the digits into numbers in the published types.
 * There, the numbers are accepted too.
 */
export type KeyName = `${keyof typeof KEYS}` | keyof typeof KEYS
