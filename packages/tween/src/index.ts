import type { Engine, NodeId, NumberField, TraitDataSchema, TraitDefinition } from '@ineka/engine'
import type { TweenOptions, ValueTweenOptions } from './animation'
import type { Tween } from './playback'
import type { SequenceOptions, SequenceStep } from './sequence'
import { Animation, TraitAnimation, ValueAnimation } from './animation'
import { getPlayer } from './player'
import { Sequence } from './sequence'

export type { TweenOptions, ValueTweenOptions } from './animation'
export * from './easing'
export type { Tween, TweenState } from './playback'
export type { SequenceOptions, SequenceStep } from './sequence'

/** The number fields of a trait, with the values to go to. */
export type TweenTargets<T extends TraitDataSchema> = {
  [K in keyof T as T[K] extends number | NumberField ? K : never]?: number
}

/**
 * Moves number fields of a trait to new values, from the ones they have when it starts.
 *
 * It uses game time: it stops while the engine is paused, and follows `engine.time.scale`.
 * It stops by itself when the node is destroyed or loses the trait. When two tweens change the same
 * field, the last one to start keeps it, and the other one goes on with its other fields.
 *
 * There is nothing to install: the first tween adds a `tween` system to the `step` phase.
 *
 * @example
 * ```ts
 * tween(engine, door, Transform, { y: -80 }, { duration: 0.5, ease: easeOutCubic })
 * ```
 */
export function tween<T extends TraitDataSchema>(engine: Engine, nodeId: NodeId, trait: TraitDefinition<T>, to: TweenTargets<T>, options: TweenOptions): Tween {
  return new TraitAnimation(getPlayer(engine), nodeId, trait, to, options).startNow()
}

/**
 * Gives a callback the values between two numbers, for what is not in a trait.
 *
 * @example
 * ```ts
 * tweenValue(engine, 0, score, value => label.text = value.toFixed(0), { duration: 1 })
 * ```
 */
export function tweenValue(engine: Engine, from: number, to: number, callback: (value: number) => void, options: ValueTweenOptions): Tween {
  return new ValueAnimation(getPlayer(engine), from, to, callback, options).startNow()
}

/**
 * Waits for some seconds of game time.
 *
 * @example
 * ```ts
 * wait(engine, 3, { onComplete: () => spawnBoss(engine) })
 *
 * // Or in an async function:
 * await wait(engine, 3).finished
 * ```
 */
export function wait(engine: Engine, seconds: number, options: Pick<ValueTweenOptions, 'node' | 'onComplete'> = {}): Tween {
  return new Animation(getPlayer(engine), options.node ?? null, { duration: seconds, onComplete: options.onComplete }).startNow()
}

/**
 * Plays steps one after the other. Each step is a function that starts it, called when its time comes.
 * A step that returns an array plays several tweens together.
 *
 * The sequence stops when a tween of the current step is stopped, for example because its node was
 * destroyed. No time is lost between two steps, even when a frame is long.
 *
 * @example
 * ```ts
 * sequence(engine, [
 *   () => tween(engine, chest, Transform, { y: 40 }, { duration: 0.3 }),
 *   () => wait(engine, 0.5),
 *   () => [
 *     tween(engine, chest, Transform, { scaleX: 2, scaleY: 2 }, { duration: 0.2 }),
 *     tween(engine, light, Light, { strength: 1 }, { duration: 0.2 }),
 *   ],
 *   () => openChest(engine, chest),
 * ], { node: chest })
 * ```
 */
export function sequence(engine: Engine, steps: readonly SequenceStep[], options: SequenceOptions = {}): Tween {
  const playback = new Sequence(getPlayer(engine), steps, options)
  try {
    playback.advance(0)
  }
  catch (error) {
    playback.stop()
    throw error
  }
  return playback
}
