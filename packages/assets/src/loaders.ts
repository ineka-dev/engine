import type { AssetLoader } from '@ineka/engine'

/** `fetch` does not fail for a missing file. */
async function download(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok)
    throw new Error(`the server answered ${response.status} ${response.statusText}`.trimEnd())
  return response.text()
}

/** Reads `.json` files. `assetsPlugin` has it already. */
export const jsonLoader: AssetLoader<any> = {
  extensions: ['json'],
  load: async (url) => {
    const text = await download(url)
    try {
      return JSON.parse(text)
    }
    catch (cause) {
      // Development servers often answer with the page of the game when a file does not exist.
      throw new Error(text.trimStart().startsWith('<')
        ? 'the server answered with a page, the file may not exist'
        : `this is not valid JSON, ${(cause as Error).message}`, { cause })
    }
  },
}

/** Reads text files as a string. `assetsPlugin` has it already. */
export const textLoader: AssetLoader<string> = {
  extensions: ['txt', 'csv', 'md', 'xml', 'glsl', 'frag', 'vert', 'wgsl'],
  load: download,
}
