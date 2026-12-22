import { Collider } from '@ineka/collision'
import { Name, Transform } from '@ineka/engine'
import { Body } from '@ineka/physics'
import { Shape } from '@ineka/pixi'
import { definePrefab } from '@ineka/scene'
import { Paddle } from '../traits'

export const PADDLE_WIDTH = 100

export const PaddlePrefab = definePrefab({
  traits: () => [
    Name({ value: 'Player Paddle' }),
    Transform(),
    Shape({ width: PADDLE_WIDTH, height: 20, cornerRadius: 4, color: '#ffffff' }),
    Collider({ width: PADDLE_WIDTH, height: 20 }),
    // Moved by the player, and not by what it hits.
    Body({ type: 'kinematic' }),
    Paddle(),
  ],
})
