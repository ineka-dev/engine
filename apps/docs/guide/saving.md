---
description: Keep a best score or a whole level in the browser, and load older saves
---

# Save the progress

Keep a best score in one line, or save a whole level with all its nodes.

<Example name="saving" region="storage" keys="Press Space as often as you can in 5 seconds, then restart" touch="Space" />

## Save a few values

Scores, settings and unlocked levels fit in one object. Write it to `localStorage` as JSON, as the example does.

Two details matter here. The `try` blocks keep the game alive where the browser refuses storage, as some private windows do. The `version` lets you change the shape of the save later:

```ts
if (save?.version === 1)
  return { version: 2, best: save.best, unlocked: ['forest'] }
```

Save when something important happens: the end of a level, a checkpoint, a changed setting. Don't write at each frame. `localStorage` stops the game while it writes.

## Save the whole level

With [`@ineka/scene`](./scenes), you don't list the values yourself. `saveScene` copies all the nodes and their traits:

```ts
import { loadScene, saveScene } from '@ineka/scene'

localStorage.setItem('my-game:level', JSON.stringify(saveScene(engine)))
```

Load it in a scene, in place of the code that creates the level:

```ts
const Level = defineScene({
  name: 'level',
  enter(engine) {
    const save = localStorage.getItem('my-game:level')
    if (save)
      loadScene(engine, JSON.parse(save))
    else
      createLevel(engine)
    addSystems(engine)
  },
})
```

Your traits need a `name`, and references between nodes need [`nodeRef()`](./advanced-traits#references-to-nodes). The [scenes guide](./scenes) lists what a save contains.

::: warning Variables are not nodes
`let score = 0` in your scene is not in the save. Put what has to survive in a trait: `createNode(engine, [Progress({ score: 0, coins: 0 })])`.
:::

## Which one?

| Your game | Save |
| --- | --- |
| Arcade, puzzle, levels in order | A few values |
| Building, farming, sandbox | The whole level |
| Adventure with checkpoints | A few values: the checkpoint, the items, the open doors |

Start with a few values. A small save survives your updates better than a copy of all the nodes.

## Let players keep their save

`localStorage` lives in one browser, and some browsers clear it after weeks without a visit. For a long game, offer the save as a file:

```ts
const file = new Blob([JSON.stringify(save)], { type: 'application/json' })
const link = document.createElement('a')
link.href = URL.createObjectURL(file)
link.download = 'my-game-save.json'
link.click()
```
