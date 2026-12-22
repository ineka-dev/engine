---
description: Build the game, prepare the page, and put it on itch.io, GitHub Pages or another host
---

# Publish your game

A finished game is a folder of static files. You can put it on itch.io, on GitHub Pages or on any web host.

## Build it

```bash
npx vite build --base ./
npx vite preview
```

The first command writes the game to `dist`. The second one serves that folder, so that you can play what your players will get.

Keep `--base ./`. Without it, the page looks for its files at the root of the site, and stays empty on itch.io.

The build leaves out [the editor](./editor) and the [tools for agents](./agents). You don't have to remove them from your code.

::: details How the editor disappears
The [`package.json` of the editor](https://github.com/ineka-dev/engine/blob/main/packages/editor/package.json) has two entries. Vite takes the real one under the `development` condition, in `vite dev`. In `vite build`, it takes a [stub](https://github.com/ineka-dev/engine/blob/main/packages/editor/src/stub.ts) where `editorPlugin` and `addCommand` do nothing. The Vite plugin of `@ineka/agent` has `apply: 'serve'`, so a build does not load it.

To give the editor to your players, for example to make levels, import `@ineka/editor/always`.
:::

## Prepare the page

**Fill the window.** The view keeps its proportions, and the CSS puts it in the center:

```ts
engine.use(pixiPlugin({ app, fitTo: window }))
```

```css
body {
  margin: 0;
  height: 100dvh;
  display: grid;
  place-items: center;
  overflow: hidden;
}
```

**Stop the page from moving.** Use `keyboardPlugin({ preventDefault: true })`, or the arrows and Space scroll the page around your game. For touch, add `touch-action: none` to the canvas in your CSS.

**Start with a click.** Browsers play no sound before the player clicks or presses a key. A [title screen](./menus) with a Play button solves this. On itch.io, the click also gives the keyboard to your game.

## On itch.io

1. Zip the content of `dist`. `index.html` has to be at the top of the zip, not in a folder.
2. [Create a project](https://itch.io/game/new), and choose **HTML** as the kind of project.
3. Upload the zip and check **This file will be played in the browser**.
4. Set the size of the view, for example 960 × 540, and check **Fullscreen button**.
5. Save it as a draft, and play it there.

::: warning If an image is missing on itch.io
Your computer may accept `Hero.PNG` for `hero.png`, and web hosts do not. Open the console of the browser: a line with `404` gives the name of the missing file.
:::

## On GitHub Pages

In the settings of the repository, open **Pages** and choose **GitHub Actions** as the source. Then add `.github/workflows/publish.yml`:

```yaml
name: Publish
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  publish:
    runs-on: ubuntu-latest
    environment: github-pages
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npx vite build --base ./
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - uses: actions/deploy-pages@v4
```

Each push to `main` now puts the game online.

::: details Avoid old files after an update
Vite puts a hash in the name of each script and of each file that you `import`, such as `index-B7ElKx-R.js`. A new version has a new name, so browsers can keep these files forever. If you choose the headers of your host:

| Files | `Cache-Control` |
| --- | --- |
| `index.html` | `no-cache`, so that the browser asks each time |
| `assets/*` | `public, max-age=31536000, immutable` |
| Files from `public` | `max-age=3600` |

Vite copies `public` as it is. `level-1.json` keeps its name, and a player may load the old level with the new code. Import the file with `?url` to give it a hash.
:::

## Before you share the link

- Play from the start to the end with `vite preview`.
- Try a slow phone. See [Performance](./performance) if the game struggles.
- Switch tabs, resize the window and unplug the gamepad. The game should pause or go on.
- Play in a private window, where the [saves](./saving) start empty.
