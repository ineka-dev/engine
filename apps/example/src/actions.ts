import { defineActions } from '@ineka/actions'

/** What the player can do, whatever they play with. */
export const Gameplay = defineActions('gameplay', {
  launch: ['keyboard:Space', 'gamepad:A', 'pointer:LEFT'],
  move: {
    left: ['keyboard:KeyA', 'keyboard:ArrowLeft', 'gamepad:LEFT_X-'],
    right: ['keyboard:KeyD', 'keyboard:ArrowRight', 'gamepad:LEFT_X+'],
  },
})
