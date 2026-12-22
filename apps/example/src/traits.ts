import { defineTrait } from '@ineka/engine'

export const Paddle = defineTrait({}, { name: 'Paddle' })
export const Brick = defineTrait({}, { name: 'Brick' })
export const DeathZone = defineTrait({}, { name: 'DeathZone' })
/** The ball stays on the paddle until the player launches it. */
export const Ball = defineTrait({ isHeld: true }, { name: 'Ball' })
