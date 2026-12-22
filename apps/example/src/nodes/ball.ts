import { Collider } from '@ineka/collision'
import { Name, Transform } from '@ineka/engine'
import { Body } from '@ineka/physics'
import { Shape } from '@ineka/pixi'
import { definePrefab } from '@ineka/scene'
import { Ball } from '../traits'

export const BALL_RADIUS = 8

export const BallPrefab = definePrefab({
  traits: () => [
    Name({ value: 'Ball' }),
    Transform(),
    Shape({ kind: 'circle', width: BALL_RADIUS * 2, height: BALL_RADIUS * 2, color: '#ff3b30' }),
    Collider({ radius: BALL_RADIUS }),
    // It bounces without losing any speed.
    Body({ bounce: 1, friction: 0, lockRotation: true }),
    Ball(),
  ],
})
