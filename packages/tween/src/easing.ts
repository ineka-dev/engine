/**
 * Turns the time of a tween into its progress. It receives a number from 0 to 1 and returns 0 at the
 * start and 1 at the end. It can go below 0 or above 1 in between.
 */
export type Easing = (t: number) => number

/** How far `back` goes past the end: 10%. */
const OVERSHOOT = 1.70158

/** Plays an easing backwards: what it did at the start, it does at the end. */
function reverse(ease: Easing, t: number): number {
  return 1 - ease(1 - t)
}

/** Half of the way in one direction, half in the other. */
function mirror(ease: Easing, t: number): number {
  return t < 0.5 ? ease(t * 2) / 2 : 1 - ease(2 - t * 2) / 2
}

/** The same speed all the way. */
export const linear: Easing = t => t

/** Starts slowly, a little. */
export const easeInSine: Easing = t => 1 - Math.cos(t * Math.PI / 2)
/** Ends slowly, a little. */
export const easeOutSine: Easing = t => Math.sin(t * Math.PI / 2)
/** Starts and ends slowly, a little. */
export const easeInOutSine: Easing = t => (1 - Math.cos(t * Math.PI)) / 2

/** Starts slowly. */
export const easeInQuad: Easing = t => t * t
/** Ends slowly. */
export const easeOutQuad: Easing = t => reverse(easeInQuad, t)
/** Starts and ends slowly. */
export const easeInOutQuad: Easing = t => mirror(easeInQuad, t)

/** Starts very slowly. */
export const easeInCubic: Easing = t => t * t * t
/** Ends very slowly. */
export const easeOutCubic: Easing = t => reverse(easeInCubic, t)
/** Starts and ends very slowly. */
export const easeInOutCubic: Easing = t => mirror(easeInCubic, t)

/** Almost still, then very fast. */
export const easeInExpo: Easing = t => t <= 0 ? 0 : 2 ** (10 * t - 10)
/** Very fast, then almost still. */
export const easeOutExpo: Easing = t => reverse(easeInExpo, t)
/** Almost still at both ends, very fast in the middle. */
export const easeInOutExpo: Easing = t => mirror(easeInExpo, t)

/** Goes back a little before it starts. */
export const easeInBack: Easing = t => t * t * ((OVERSHOOT + 1) * t - OVERSHOOT)
/** Goes a little too far, then comes back. */
export const easeOutBack: Easing = t => reverse(easeInBack, t)
/** Goes back a little before it starts, and a little too far at the end. */
export const easeInOutBack: Easing = t => mirror(easeInBack, t)

/** Goes too far, then shakes less and less, like a spring. */
export const easeOutElastic: Easing = t => t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * Math.PI * 2 / 3) + 1
/** Shakes more and more, then goes. */
export const easeInElastic: Easing = t => reverse(easeOutElastic, t)
/** Shakes at the start and at the end. */
export const easeInOutElastic: Easing = t => mirror(easeInElastic, t)

/** Bounces lower and lower at the end, like a ball that falls. */
export const easeOutBounce: Easing = (t) => {
  if (t < 4 / 11)
    return 7.5625 * t * t
  if (t < 8 / 11)
    return 7.5625 * (t - 6 / 11) ** 2 + 0.75
  if (t < 10 / 11)
    return 7.5625 * (t - 9 / 11) ** 2 + 0.9375
  return 7.5625 * (t - 10.5 / 11) ** 2 + 0.984375
}
/** Bounces higher and higher, then goes. */
export const easeInBounce: Easing = t => reverse(easeOutBounce, t)
/** Bounces at the start and at the end. */
export const easeInOutBounce: Easing = t => mirror(easeInBounce, t)
