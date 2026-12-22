/**
 * Runs what is typed in the console, with the given names in reach.
 * Returns the value of the last statement, as the console of a browser does.
 */
export function evaluate(code: string, scope: Record<string, unknown>): unknown {
  // `with` lets the code read names that are only known when it runs. It needs sloppy mode,
  // which is what code made by `Function` gets.
  // eslint-disable-next-line no-new-func
  const run = new Function('scope', 'code', 'with (scope) { return eval(code) }')
  return run(scope, isExpression(code) ? `(${code}\n)` : code)
}

/** Whether the code can be put in parentheses: `{ a: 1 }` is then an object, and not a block. */
function isExpression(code: string): boolean {
  try {
    // eslint-disable-next-line no-new-func
    void new Function(`(${code}\n)`)
    return true
  }
  catch {
    return false
  }
}
