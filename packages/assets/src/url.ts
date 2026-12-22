/** The names used by loaders, for the types whose name is not already an extension. */
const EXTENSIONS_BY_TYPE: Record<string, string> = { 'plain': 'txt', 'svg+xml': 'svg', 'javascript': 'js', 'markdown': 'md' }

/** The extension of a file, in lower case and without the dot, or '' when it has none. */
export function getExtension(url: string): string {
  if (/^data:/i.test(url)) {
    // `data:image/png;base64,...`. Without a type, it is text.
    const type = /^data:[^/;,]+\/(?:x-)?([^;,]+)/i.exec(url)?.[1].toLowerCase() ?? 'plain'
    return EXTENSIONS_BY_TYPE[type] ?? type
  }
  const path = url.split(/[?#]/, 1)[0]
  return /\.([^./]+)$/.exec(path)?.[1].toLowerCase() ?? ''
}

/** Adds the base path, except to a URL that is already complete or starts with `/`. */
export function resolveUrl(basePath: string, url: string): string {
  if (!basePath || /^(?:[a-z][a-z\d+.-]*:|\/)/i.test(url))
    return url
  return `${basePath.replace(/\/$/, '')}/${url}`
}

/** For messages: data URLs can be huge. */
export function shorten(url: string): string {
  return url.length > 100 ? `${url.slice(0, 60)}...` : url
}
