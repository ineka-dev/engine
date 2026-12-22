# @ineka/pointer

The mouse, touch and pens for [Ineka](https://github.com/ineka-dev/engine) games.

```bash
npm install @ineka/pointer
```

It needs a renderer that sets `engine.context.view`, such as `@ineka/pixi`. The order of the plugins does not matter.

```ts
import { getPointer, isNodeClicked, isPointerDown, pointerPlugin } from '@ineka/pointer'

engine.use(pointerPlugin({ blockContextMenu: true }))

engine.addSystem('step', (engine) => {
  if (isNodeClicked(engine, playButton))
    startGame()

  const pointer = getPointer(engine)
  if (pointer && isPointerDown(engine, 'RIGHT')) {
    const { x, y } = pointer.world
    moveTo(player, x, y)
  }
}, { name: 'mouse' })
```

- `pointer.world` is a position in the world, and `pointer.view` a position on the screen of the game. Both are right when the page scales the canvas, and `world` follows the camera.
- `getPointers(engine)` gives every finger. Give one to `isPointerDown(engine, 'LEFT', pointer)` to read only that one.
- `isPointerOver(engine, node)` and `isNodeClicked(engine, node)` use the rectangle around what the node draws.
- `getWheel(engine)` is how far the wheel has just turned, in pixels.

## Options

| Option | Default | |
| --- | --- | --- |
| `blockContextMenu` | `false` | A right click on the game does not open the menu of the browser. |
| `preventScroll` | `false` | The wheel does not scroll the page while the pointer is over the game. |
