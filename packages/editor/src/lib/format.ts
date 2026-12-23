const MAX_ITEMS = 20
const MAX_DEPTH = 2

/** Describes any value on a line, without ever failing or going through a whole object graph. */
export function formatValue(value: unknown, depth: number = 0): string {
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value)
    case 'bigint':
      return `${value}n`
    case 'function':
      return `ƒ ${value.name || 'anonymous'}()`
    case 'object':
      if (value !== null) {
        try {
          return formatObject(value, depth)
        }
        catch {
          return '[unreadable]'
        }
      }
  }
  return String(value)
}

function formatObject(value: object, depth: number): string {
  if (value instanceof Error)
    return `${value.name}: ${value.message}`
  if (value instanceof Date)
    return value.toISOString()

  const name = Object.getPrototypeOf(value)?.constructor?.name ?? 'Object'
  if (depth >= MAX_DEPTH)
    return Array.isArray(value) ? `Array(${value.length})` : name

  const list = (items: string[], total: number): string => total > items.length ? [...items, `… ${total - items.length} more`].join(', ') : items.join(', ')
  const format = (item: unknown): string => formatValue(item, depth + 1)

  if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    const items = Array.isArray(value) ? value : Array.from(value as Float32Array)
    const prefix = Array.isArray(value) ? '' : `${name}(${items.length}) `
    return `${prefix}[${list(items.slice(0, MAX_ITEMS).map(format), items.length)}]`
  }
  if (value instanceof Map)
    return `Map(${value.size}) {${list([...value].slice(0, MAX_ITEMS).map(([key, item]) => `${format(key)} => ${format(item)}`), value.size)}}`
  if (value instanceof Set)
    return `Set(${value.size}) {${list([...value].slice(0, MAX_ITEMS).map(format), value.size)}}`

  const keys = Object.keys(value)
  const prefix = name === 'Object' ? '' : `${name} `
  if (keys.length === 0)
    return `${prefix}{}`
  return `${prefix}{ ${list(keys.slice(0, MAX_ITEMS).map(key => `${key}: ${format((value as Record<string, unknown>)[key])}`), keys.length)} }`
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** `338K`, `1.2M`. */
export function formatCount(count: number): string {
  return compact.format(count)
}

/** `1 draw call`, `40 draw calls`. */
export function formatPlural(count: number, name: string): string {
  return `${formatCount(count)} ${name}${count === 1 ? '' : 's'}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024)
    return `${bytes} B`
  if (bytes < 1024 ** 2)
    return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}
