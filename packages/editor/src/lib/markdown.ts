/** A small part of Markdown: what coding agents write. It gives data and no HTML, so that nothing in it can run. */
export type Inline
  = | { type: 'text' | 'code', text: string }
    | { type: 'bold' | 'italic', children: Inline[] }
    | { type: 'link', href: string, children: Inline[] }

export type Block
  = | { type: 'paragraph' | 'heading', children: Inline[] }
    | { type: 'code', text: string }
    | { type: 'list', start: number | null, items: Block[][] }
    | { type: 'quote', blocks: Block[] }
    | { type: 'rule' }

const FENCE = /^\s*(`{3,}|~{3,})/
const HEADING = /^#{1,6}\s+(\S.*)$/
const RULE = /^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/
const QUOTE = /^>\s?/
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(?=\S)/
const TABLE = /^\s*\|/

export function parseMarkdown(text: string): Block[] {
  return parseBlocks(text.replaceAll('\r\n', '\n').split('\n'))
}

function parseBlocks(lines: readonly string[]): Block[] {
  const blocks: Block[] = []
  let index = 0
  /** Takes the lines from here while they match. */
  const take = (isMatch: (line: string) => boolean): string[] => {
    const start = index
    while (index < lines.length && isMatch(lines[index]))
      index++
    return lines.slice(start, index)
  }

  while (index < lines.length) {
    const line = lines[index]
    const fence = FENCE.exec(line)?.[1]
    if (fence) {
      index++
      // The end is not there yet while the text is being written.
      const code = take(other => !other.trim().startsWith(fence) || other.trim().length > fence.length)
      index++
      const indent = line.length - line.trimStart().length
      blocks.push({ type: 'code', text: code.map(other => other.slice(Math.min(indent, other.length - other.trimStart().length))).join('\n') })
    }
    else if (line.trim() === '') {
      index++
    }
    else if (HEADING.test(line)) {
      index++
      blocks.push({ type: 'heading', children: parseInline(HEADING.exec(line)![1].replace(/\s#+\s*$/, '')) })
    }
    else if (RULE.test(line)) {
      index++
      blocks.push({ type: 'rule' })
    }
    else if (QUOTE.test(line)) {
      blocks.push({ type: 'quote', blocks: parseBlocks(take(other => QUOTE.test(other)).map(other => other.replace(QUOTE, ''))) })
    }
    else if (ITEM.test(line)) {
      blocks.push(parseList())
    }
    else if (TABLE.test(line)) {
      // The columns of a table are lined up by the agent, most of the time.
      blocks.push({ type: 'code', text: take(other => TABLE.test(other)).join('\n') })
    }
    else {
      const start = index++
      take(other => other.trim() !== '' && ![FENCE, HEADING, RULE, QUOTE, ITEM].some(other_ => other_.test(other)))
      blocks.push({ type: 'paragraph', children: parseInline(lines.slice(start, index).map(other => other.trim()).join('\n')) })
    }
  }
  return blocks

  function parseList(): Block {
    const [, indent, marker] = ITEM.exec(lines[index])!
    const isOrdered = /\d/.test(marker)
    const items: Block[][] = []
    while (index < lines.length) {
      const match = ITEM.exec(lines[index])
      if (!match || match[1].length > indent.length + 1 || /\d/.test(match[2]) !== isOrdered)
        break
      const width = match[0].length
      const first = lines[index++].slice(width)
      // Everything further to the right is in the item, and so are the lines that go on with its text.
      const rest = take((other) => {
        if (other.trim() === '')
          return ITEM.test(lines[index + 1] ?? '') || /^\s{2,}\S/.test(lines[index + 1] ?? '')
        return other.length - other.trimStart().length > indent.length || (lines[index - 1].trim() !== '' && ![FENCE, HEADING, RULE, QUOTE, ITEM].some(start => start.test(other)))
      })
      items.push(parseBlocks([first, ...rest.map(other => other.slice(Math.min(width, other.length - other.trimStart().length)))]))
    }
    return { type: 'list', start: isOrdered ? Number.parseInt(marker) : null, items }
  }
}

const INLINE = [
  /(?<ticks>`+)(?<code>[^`]|[^`][\s\S]*?[^`])\k<ticks>(?!`)/,
  /\[(?<label>[^\]]+)\]\((?<href>[^\s()]+)(?:\s+"[^"]*")?\)/,
  /(?<url>https?:\/\/[^\s<>()[\]`"']+[^\s<>()[\]`"'.,;:!?])/,
  /\*\*(?<bold>\S|\S[\s\S]*?\S)\*\*/,
  /\*(?<italic>[^\s*]|[^\s*][^*]*[^\s*])\*/,
  /(?<![\p{L}\p{N}_])_(?<underlined>[^\s_]|[^\s_][^_]*[^\s_])_(?![\p{L}\p{N}_])/u,
]

function parseInline(text: string): Inline[] {
  // The first one in the text wins, and then the first one in the list: nothing is read inside of code.
  let found: RegExpExecArray | null = null
  for (const pattern of INLINE) {
    const match = pattern.exec(text)
    if (match && (!found || match.index < found.index))
      found = match
  }
  if (!found)
    return text ? [{ type: 'text', text }] : []

  const before = text.slice(0, found.index)
  const after = text.slice(found.index + found[0].length)
  return [...before ? [{ type: 'text' as const, text: before }] : [], toInline(found), ...parseInline(after)]
}

function toInline({ 0: source, groups = {} }: RegExpExecArray): Inline {
  const { code, label, href, url, bold, italic, underlined } = groups
  if (code !== undefined)
    return { type: 'code', text: /^ \s*\S.* $/s.test(code) ? code.slice(1, -1) : code }
  if (bold !== undefined)
    return { type: 'bold', children: parseInline(bold) }
  if (italic !== undefined || underlined !== undefined)
    return { type: 'italic', children: parseInline(italic ?? underlined) }
  if (url !== undefined)
    return { type: 'link', href: url, children: [{ type: 'text', text: url }] }
  // `javascript:` and the files of the project have nowhere to go.
  return /^https?:\/\//i.test(href) ? { type: 'link', href, children: parseInline(label) } : label === href ? { type: 'code', text: label } : { type: 'text', text: source.startsWith('[') ? `${label} (${href})` : source }
}
