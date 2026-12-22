const MAX_LENGTH = 60

export function isClass(value: unknown): boolean {
  return typeof value === 'function' && /^class\b/.test(Function.prototype.toString.call(value))
}

/**
 * The parameters of a function, as they are written in its code: "(x, y = 0)".
 * Null when they cannot be known, for a function of the browser or a class.
 */
export function getSignature(run: (...args: any[]) => unknown): string | null {
  const source = Function.prototype.toString.call(run)
  if (/^class\b/.test(source) || /\{\s*\[native code\]\s*\}$/.test(source))
    return null

  const single = /^(?:async\s+)?([\w$]+)\s*=>/.exec(source)
  if (single)
    return `(${single[1]})`

  const start = source.indexOf('(')
  const end = findClosing(source, start)
  if (start < 0 || end < 0)
    return null
  const signature = source.slice(start, end + 1).replace(/\s+/g, ' ').replace(/,? \)$/, ')').replace('( ', '(')
  return signature.length > MAX_LENGTH ? '(…)' : signature
}

/** Goes through code and tells where text and brackets start and end. */
export function scan(code: string, from: number = 0, onClose?: (start: number, end: number) => boolean): { isInText: boolean, open: number[] } {
  const open: number[] = []
  let quote = ''
  for (let index = Math.max(from, 0); index < code.length; index++) {
    const character = code[index]
    if (quote) {
      if (character === '\\')
        index++
      else if (character === quote)
        quote = ''
    }
    else if ('"\'`'.includes(character)) {
      quote = character
    }
    else if ('([{'.includes(character)) {
      open.push(index)
    }
    else if (')]}'.includes(character)) {
      const start = open.pop()
      if (start !== undefined && onClose?.(start, index))
        break
    }
  }
  return { isInText: quote !== '', open }
}

function findClosing(code: string, start: number): number {
  let closing = -1
  scan(code, start, (opened, index) => {
    if (opened === start)
      closing = index
    return opened === start
  })
  return closing
}
