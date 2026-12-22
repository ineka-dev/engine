import type { Engine } from '@ineka/engine'
import { createNode, Transform } from '@ineka/engine'
import { isKeyPressed, keyboardPlugin } from '@ineka/keyboard'
import { Text } from '@ineka/pixi'

// #region storage
const KEY = 'my-game:save'

interface Save { version: 1, best: number }

function readSave(): Save {
  try {
    const save = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null
    if (save?.version === 1)
      return save
  }
  catch { /* The browser refuses storage, or somebody has edited the file. */ }
  return { version: 1, best: 0 }
}

function writeSave(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
  }
  catch { /* Private windows and full disks: the game goes on without it. */ }
}
// #endregion storage

export function setup(engine: Engine): void {
  engine.use(keyboardPlugin({ preventDefault: true }))
  const save = readSave()
  let score = 0
  let time = 5

  const label = createNode(engine, [Transform({ x: 320, y: 160 }), Text({ size: 32 })])
  const best = createNode(engine, [Transform({ x: 320, y: 220 }), Text({ size: 18, color: '#ffb020' })])

  engine.addSystem('fixed-step', (engine, delta) => {
    const { text } = engine.get(Text).data
    if (score > 0 || isKeyPressed(engine, 'SPACE'))
      time -= delta
    if (time > 0 && isKeyPressed(engine, 'SPACE'))
      score++

    if (score > save.best && time <= 0) {
      save.best = score
      writeSave(save)
    }
    text[label] = time > 0 ? `${score} in ${time.toFixed(1)} s` : `${score} presses!`
    text[best] = `Best: ${save.best}`
  }, { name: 'rules' })
}
