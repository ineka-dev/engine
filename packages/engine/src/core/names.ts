/** How many letters are missing, added, replaced or swapped between two words. */
function getDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0))
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
    }
  }
  return rows[a.length][b.length]
}

/**
 * The known name that someone probably meant, or undefined when none is close:
 * "physcis" gives "physics". For the messages of packages.
 */
export function findSimilarName(name: string, known: Iterable<string>): string | undefined {
  const allowed = name.length < 4 ? 0 : name.length < 8 ? 1 : 2
  let closest: string | undefined
  let closestDistance = allowed + 1
  for (const other of known) {
    if (Math.abs(other.length - name.length) > allowed)
      continue
    const distance = getDistance(name.toLowerCase(), other.toLowerCase())
    if (distance < closestDistance)
      [closest, closestDistance] = [other, distance]
  }
  return closest
}
