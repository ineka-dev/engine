---
description: Build the game and put it on itch.io, GitHub Pages or another host
---

# Publish your game

Your game is a folder of static files. You can put it on itch.io, on GitHub Pages or on any web host.

## Build it

```bash
npx vite build --base ./
npx vite preview
```

The first command writes the game to `dist`. The second one serves that folder, so that you can play the version that your players will get.

`--base ./` matters: without it, the page looks for its files at the root of the site and shows a black screen on itch.io.

The build leaves out [the editor](./editor). It also removes the chat and the tools for agents, and the commands that you added to the console do nothing.

## Prepare the page

**Fill the screen.** Let the canvas grow with the window and keep its proportions:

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
  background: #10141c;
}
```

**Stop the page from moving.** Install the keyboard with `keyboardPlugin({ preventDefault: true })`, or the arrows and Space scroll the page that contains your game. For touch, add `touch-action: none` to the canvas in your CSS.

**Start with a click.** Browsers play no sound before the player clicks or presses a key. A title screen with a Play button solves this. In a page such as itch.io, it also gives the keyboard to your game.

## On itch.io

1. Zip the content of `dist`. `index.html` has to be at the top of the zip, not in a folder.
2. [Create a project](https://itch.io/game/new), and choose **HTML** as the kind of project.
3. Upload the zip and check **This file will be played in the browser**.
4. Set the size of the view, for example 960 × 540, and check **Fullscreen button**.
5. Save it as a draft, and play it on your phone too.

## On GitHub Pages

Push your project to GitHub, then add `.github/workflows/publish.yml`:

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

In the settings of the repository, open **Pages** and choose **GitHub Actions** as the source. Your game goes online at each push.

## Before you share the link

- Play from the start to the end with `vite preview`. A file that loads in development can be missing from `public`.
- Try a slow phone. Look at [Performance](./performance) if it struggles.
- Unplug the gamepad, switch tabs, resize the window: the game should pause or go on.
- Play once in a private window, where your [saves](./saving) start empty.
- Ask somebody who has not seen the game to play it, and say nothing while they do. Write down where they stop.
