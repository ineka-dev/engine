import type { HeadConfig, PageData, UserConfig } from 'vitepress'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { getFile, getPaths } from '../llms/files.ts'

type VitePlugin = Extract<NonNullable<NonNullable<UserConfig['vite']>['plugins']>[number], { name: string }>

/** In development, the same files as on the site, from the current sources. */
export function serveLlms(base: string): VitePlugin {
  return {
    name: 'ineka:llms',
    configureServer({ middlewares }) {
      middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0] ?? ''
        // VitePress asks for the page of a guide as a script, at the same address.
        if (!path.startsWith(base) || !/\.(?:md|txt)$/.test(path) || request.headers['sec-fetch-dest'] === 'script')
          return next()
        const text = getFile(decodeURIComponent(path.slice(base.length)), `http://${request.headers.host}${base}`)
        if (text === undefined)
          return next()
        response.setHeader('Content-Type', `text/${path.endsWith('.md') ? 'markdown' : 'plain'}; charset=utf-8`)
        response.end(text)
      })
    },
  }
}

export function writeLlms(folder: string): void {
  for (const path of getPaths()) {
    const file = join(folder, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, getFile(path)!)
  }
}

/** Tells where the Markdown of a page is. */
export function getMarkdownLink(base: string, { relativePath }: PageData): HeadConfig[] {
  return getPaths().includes(relativePath)
    ? [['link', { rel: 'alternate', type: 'text/markdown', href: base + relativePath }]]
    : []
}
