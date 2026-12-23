import type { Engine } from '@ineka/engine'
import { createTestGame } from '@ineka/test'
import { describe, expect, it } from 'vitest'

const examples = import.meta.glob<{ setup: (engine: Engine) => void | Promise<void> }>(['./**/*.ts', '!./**/*.test.ts'], { eager: true })

/** The guides show these files: two seconds of each one must go by without an error. */
describe('the examples of the guides', () => {
  it.each(Object.entries(examples))('%s runs', async (_, { setup }) => {
    using game = await createTestGame(setup)
    const { steps } = await game.advance({ steps: 120 })
    expect(steps).toBe(120)
  })
})
