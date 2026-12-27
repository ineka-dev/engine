---
description: Keep a best score or a whole level in the browser, load older saves, know the limits of the storage
---

# Save the progress

| Your game | Save |
| --- | --- |
| Arcade, puzzle, levels in order | [A few values](#save-a-few-values) |
| Adventure with checkpoints | A few values: the checkpoint, the items, the open doors |
| Building, farming, sandbox | [The whole level](#save-the-whole-level) |

Start with a few values if you can. A small save is easier to keep working when you update the game.

## Save a few values

`localStorage` keeps text in the browser:

```ts
const KEY = 'my-game:save'

interface Save { version: 1, best: number }

function readSave(): Save {
  try {
    const save = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null
    if (save?.version === 1)
      return save
  }
  catch { /* No access to the storage, or a broken save. */ }
  return { version: 1, best: 0 }
}

function writeSave(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
  }
  catch { /* The game goes on without a save. */ }
}
```

Read the save when the game starts, and write it when something important happens:

```ts
const save = readSave()

if (score > save.best) {
  save.best = score
  writeSave(save)
}
```

- The `try` blocks keep the game alive when the browser refuses storage, or when it is full.
- `version` lets you change the save later.
- Do not write at each frame: the game waits while `localStorage` writes.

::: details Read the saves of older versions
Give each version one function that leads to the next one:

```ts
const MIGRATIONS: Record<number, (save: any) => any> = {
  1: save => ({ version: 2, best: save.best, unlocked: ['forest'] }),
  2: save => ({ ...save, version: 3, volume: 1 }),
}

function migrate(save: any): Save {
  while (MIGRATIONS[save.version])
    save = MIGRATIONS[save.version](save)
  return save
}
```

Once a version is out, leave its function alone: some players still need it. Keep one real save of each version in a [test](./testing).

A save can also be newer than the game, when a player has an old tab open. Copy the text to another key before you overwrite a version that you do not know.
:::

## Save the whole level

`saveScene` from [`@ineka/scene`](./scenes) copies all the nodes and their traits:

```ts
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

Your traits need a `name`, and references between nodes need [`nodeRef()`](./advanced-traits#references-to-nodes). See [what a save contains](./scenes#know-what-is-saved).

::: warning Variables are not saved
A `let score = 0` in your scene is not in the save. Put it in a trait: `createNode(engine, [Progress({ score: 0 })])`.
:::

::: details How big is a saved level?
Nodes with a position, a `Sprite` and one more trait, on a Ryzen 7 7800X3D:

| Nodes | Text | Save | Load |
| --- | --- | --- | --- |
| 100 | 9 kB | 0.3 ms | 5 ms |
| 1,000 | 87 kB | 1.5 ms | 20 ms |
| 10,000 | 866 kB | 33 ms | 141 ms |

For a big level, save the part that changes with `saveScene(engine, node)`, and create the rest with code.

`localStorage` holds about 5 MB for a whole origin. The games under `you.github.io` share it, so start each key with the name of the game. For more data, use IndexedDB.
:::

## Let players keep their save

Players lose `localStorage` when they clear their data. Safari also deletes it after seven days of use without a visit to your site. For a long game, offer the save as a file:

```ts
const file = new Blob([JSON.stringify(save)], { type: 'application/json' })
const link = document.createElement('a')
link.href = URL.createObjectURL(file)
link.download = 'my-game-save.json'
link.click()
```
