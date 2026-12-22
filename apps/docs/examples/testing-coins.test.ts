import { createTestGame } from '@ineka/test'
import { expect, it } from 'vitest'
import { setup } from './testing-coins'

// The tests of the guide `testing.md`: keep them the same.
it('opens the door after the last coin', async () => {
  using game = await createTestGame(setup)

  await game.until('count(Coin) == 1', { hold: ['keyboard:ArrowRight'] })
  expect(game.get('Door.isOpen')).toBe(false)

  await game.until('Door.isOpen', { hold: ['keyboard:ArrowRight'] })
  expect(game.count('Coin')).toBe(0)
})

it('stops at the edge of the screen', async () => {
  using game = await createTestGame(setup)
  game.set('Player.Transform.x', 600)
  await game.advance({ steps: 60, hold: ['keyboard:ArrowRight'] })
  expect(game.get('Player.Transform.x')).toBe(620)
})

it('tells what has happened', async () => {
  using game = await createTestGame(setup)
  const report = await game.advance({
    steps: 60,
    hold: ['keyboard:ArrowRight'],
    watch: ['Player.Transform.x'],
  })
  expect(report).toMatchObject({
    steps: 60,
    destroyed: { Coin: 1 },
    watched: { 'Player.Transform.x': { from: 100, to: 300, min: 100, max: 300 } },
  })
})
