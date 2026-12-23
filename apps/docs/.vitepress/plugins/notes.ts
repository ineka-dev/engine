import type { MarkdownRenderer } from 'vitepress'

const KINDS = ['info', 'tip', 'warning', 'danger']

/** Shows `::: tip` with the Alert of fndn/ui, `::: code-group` with its Tabs, and `::: details` as a folded note for experienced developers. */
export function notesPlugin(md: MarkdownRenderer): void {
  for (const kind of KINDS) {
    md.renderer.rules[`container_${kind}_open`] = (tokens, index) => {
      const title = tokens[index].info.trim().slice(kind.length).trim()
      return `<Note kind="${kind}"${title ? ` title="${md.utils.escapeHtml(title)}"` : ''}>\n`
    }
    md.renderer.rules[`container_${kind}_close`] = () => '</Note>\n'
  }

  md.renderer.rules.container_details_open = (tokens, index) =>
    `<InDepth title="${md.utils.escapeHtml(tokens[index].info.trim().slice('details'.length).trim())}">\n`
  md.renderer.rules.container_details_close = () => '</InDepth>\n'

  md.renderer.rules['container_code-group_open'] = (tokens, index) => {
    const labels: string[] = []
    for (let i = index + 1; tokens[i].type !== 'container_code-group_close'; i++) {
      if (tokens[i].type !== 'fence')
        continue
      labels.push(/\[(.*)\]/.exec(tokens[i].info)?.[1] ?? tokens[i].info)
      tokens[i].meta = { ...tokens[i].meta, tab: labels.length - 1 }
    }
    return `<CodeTabs labels="${md.utils.escapeHtml(labels.join('|'))}">\n`
  }
  md.renderer.rules['container_code-group_close'] = () => '</CodeTabs>\n'

  const fence = md.renderer.rules.fence!
  md.renderer.rules.fence = (tokens, index, options, env, self) => {
    const html = fence(tokens, index, options, env, self)
    const tab: number | undefined = tokens[index].meta?.tab
    return tab === undefined ? html : `<template #tab-${tab}>\n${html}\n</template>\n`
  }
}
