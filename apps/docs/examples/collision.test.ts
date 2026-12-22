import { createTestGame } from '@ineka/test'
import { expect, it } from 'vitest'
import { setup } from './collision'

// The tests of the guide `testing.md`: keep them the same.
it('takes the coin in the corner', async () => {
  using game = await createTestGame(setup)
  expect(game.count('Coin')).toBe(8)

  await game.until('Player.Transform.y < 70', { hold: ['keyboard:ArrowUp'] })
  await game.until('count(Coin) == 7', { hold: ['keyboard:ArrowLeft'] })
})

it('stops at the wall', async () => {
  using game = await createTestGame(setup)
  await game.advance({ steps: 120, hold: ['keyboard:ArrowRight'] })
  expect(game.get('Player.Transform.x')).toBeCloseTo(156, 0)
})

it('walks slowly in the mud', async () => {
  using game = await createTestGame(setup)
  game.set('Player.Transform.x', 320)
  await game.advance({ steps: 30, hold: ['keyboard:ArrowRight'] })
  expect(game.get('Player.Transform.x')).toBeLessThan(370)
})

it('tells what has happened', async () => {
  using game = await createTestGame(setup)
  const report = await game.advance({
    steps: 60,
    hold: ['keyboard:ArrowLeft'],
    watch: ['Player.Transform.x'],
  })
  expect(report.watched).toMatchObject({ 'Player.Transform.x': { from: 110, to: 23.95 } })
})
