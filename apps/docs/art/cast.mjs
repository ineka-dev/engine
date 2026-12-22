// @ts-check
/**
 * The characters and the things of the examples, drawn in code: `node art/build.mjs` makes the spritesheet.
 * Each drawing is an SVG with the size it has in a game, in pixels.
 *
 * The rings come from the logo: a node is a ring, so coins are rings and Ino has one on the antenna.
 */

const INK = '#2a2352'

/** The same numbers each time, or the image would change with each build. */
const scatter = (/** @type {number} */ i, /** @type {number} */ seed) => {
  const value = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453
  return value - Math.floor(value)
}

/** @type {Record<string, { width: number, height: number, svg: string }>} */
export const CAST = {}
/** @type {Record<string, string[]>} */
export const ANIMATIONS = {}

/**
 * @param {string} name
 * @param {number} width
 * @param {number} height
 * @param {string} svg
 */
function draw(name, width, height, svg) {
  CAST[name] = { width, height, svg }
}

/**
 * @param {string} name
 * @param {number} count
 * @param {(frame: number) => void} frame
 */
function animate(name, count, frame) {
  ANIMATIONS[name] = Array.from({ length: count }, (_, i) => {
    frame(i)
    return `${name}-${i}`
  })
}

const eye = (/** @type {number} */ x, /** @type {number} */ y, size = 1, open = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${2.6 * size}" ry="${Math.max(0.7, 3.8 * size * open)}" fill="${INK}"/>${open > 0.5 ? `<circle cx="${x + 0.8 * size}" cy="${y - 1.5 * size}" r="${size}" fill="#fff"/>` : ''}`

/**
 * The part of a circle that the light does not reach.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {string} color
 */
function shade(x, y, r, color) {
  const shift = r * 0.32
  const half = Math.sqrt(r * r - shift * shift / 2) * Math.SQRT1_2
  const [mx, my] = [x - shift / 2, y - shift / 2]
  return `<path d="M${mx + half} ${my - half}A${r} ${r} 0 1 1 ${mx - half} ${my + half}A${r} ${r} 0 0 0 ${mx + half} ${my - half}Z" fill="${color}"/>`
}

// ---------------------------------------------------------------- Ino, the hero

/** Ino looks to the right. 40 by 48, with the feet at the bottom. */
function ino({ bob = 0, left = 0, right = 0, leftY = 0, rightY = 0, open = 1, lean = 0, stretch = 0, antenna = 0, mouth = 'smile', body = '#ff9d2e', shade = '#f27d1c', light = '#ffc071', ring = '#5a5fff', foot = '#b8481a' } = {}) {
  const top = 15 + bob - stretch
  const bottom = 43 + bob * 0.4
  const h = bottom - top
  const mouths = {
    smile: `<path d="M22.5 ${top + 17.5}q3.2 3 6.4 0" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`,
    open: `<path d="M22 ${top + 16.5}h7.4a3.7 4.4 0 0 1-7.4 0Z" fill="${INK}"/><path d="M23.6 ${top + 19.4}a2.6 2 0 0 1 4.2 0 3 2 0 0 1-4.2 0Z" fill="#ff6f8d"/>`,
    sad: `<path d="M22.5 ${top + 19.5}q3.2-3 6.4 0" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`,
  }
  return `<g transform="rotate(${lean} 20 44)">
    <ellipse cx="${13 + left}" cy="${44.6 + leftY}" rx="5" ry="3.4" fill="${foot}"/>
    <ellipse cx="${26 + right}" cy="${44.6 + rightY}" rx="5" ry="3.4" fill="${foot}"/>
    <path d="M20 ${top + 3}Q${19 + antenna * 0.4} ${top - 4} ${20 + antenna} ${top - 6.5}" fill="none" stroke="${shade}" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="${20 + antenna}" cy="${top - 10}" r="3.6" fill="none" stroke="${ring}" stroke-width="2.7"/>
    <path d="M5 ${top + 13}a15 13 0 0 1 30 0v${h - 22}a9 9 0 0 1-9 9h-12a9 9 0 0 1-9-9Z" fill="${body}"/>
    <path d="M5 ${bottom - 12}q15 7 30 0v3a9 9 0 0 1-9 9h-12a9 9 0 0 1-9-9Z" fill="${shade}"/>
    <path d="M9.5 ${top + 11}q1.6-6 7-7.4" fill="none" stroke="${light}" stroke-width="2.6" stroke-linecap="round"/>
    ${eye(20.5, top + 11.5, 1, open)}${eye(30, top + 11.5, 1, open)}
    <ellipse cx="17" cy="${top + 17}" rx="2.6" ry="1.6" fill="#ff7d5c" opacity=".75"/>
    ${mouths[/** @type {keyof typeof mouths} */ (mouth)]}
  </g>`
}

draw('ino', 40, 48, ino())
draw('ino-blue', 40, 48, ino({ body: '#5b8cff', shade: '#3f6ae6', light: '#a3c0ff', ring: '#ffcf3f', foot: '#2f3f9e' }))
draw('ino-green', 40, 48, ino({ body: '#4fd08a', shade: '#33b172', light: '#a1eec4', ring: '#ff6f8d', foot: '#1f7a52' }))
animate('ino-idle', 4, i => draw(`ino-idle-${i}`, 40, 48, ino({ bob: [0, 0.7, 1.4, 0.7][i], open: i === 3 ? 0.1 : 1, antenna: [0, 0.6, 0, -0.6][i] })))
animate('ino-run', 4, i => draw(`ino-run-${i}`, 40, 48, ino({
  bob: [0, -1.8, 0, -1.8][i],
  left: [6, 0, -4, 1][i],
  right: [-6, 0, 5, -1][i],
  leftY: [0, -4, -1, 0][i],
  rightY: [-1, 0, 0, -4][i],
  lean: 5,
  antenna: [-3, -4.5, -3, -4.5][i],
})))
animate('ino-jump', 1, () => draw('ino-jump-0', 40, 48, ino({ stretch: 1, left: -1, right: 2, leftY: 1.5, rightY: -2, mouth: 'open', antenna: -1.5 })))
animate('ino-hurt', 1, () => draw('ino-hurt-0', 40, 48, ino({ bob: 2, left: -2, right: 2, open: 0.1, mouth: 'sad', lean: -8, antenna: 4 })))

// ---------------------------------------------------------------- Enemies and friends

/** A slime: 40 by 28. */
function gloop({ squash = 0, body = '#f0487f', shade = '#cb2c67', light = '#ff93b4', isFlat = false } = {}) {
  const top = isFlat ? 18 : 3 + squash
  const side = 2 - squash * 0.5
  const y = top + (28 - top) * 0.45
  return `<path d="M${side} 24Q${side} ${top} 20 ${top}T${40 - side} 24q0 4-4 4H${side + 4}q-4 0-4-4Z" fill="${body}"/>
    <path d="M${side} 23q18 5 ${40 - side * 2} 0v1q0 4-4 4H${side + 4}q-4 0-4-4Z" fill="${shade}"/>
    ${isFlat ? '' : `<path d="M8 ${y}q2-6 7-7.5" fill="none" stroke="${light}" stroke-width="2.4" stroke-linecap="round"/>`}
    ${eye(15, y + 1, 0.95, isFlat ? 0.1 : 1)}${eye(25, y + 1, 0.95, isFlat ? 0.1 : 1)}
    ${isFlat ? '' : `<path d="m10.5 ${y - 5.5} 6 2.6M29.5 ${y - 5.5}l-6 2.6" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`}`
}
draw('gloop', 40, 28, gloop())
draw('gloop-green', 40, 28, gloop({ body: '#59c95f', shade: '#3ba548', light: '#abf0a6' }))
animate('gloop-walk', 4, i => draw(`gloop-walk-${i}`, 40, 28, gloop({ squash: [0, 2.5, 5, 2.5][i] })))
animate('gloop-flat', 1, () => draw('gloop-flat-0', 40, 28, gloop({ isFlat: true })))

const ghost = (/** @type {number} */ wave) => `<path d="M4 20a16 16 0 0 1 32 0v18q-3 ${4 + wave}-6.4 0t-6.4 0-6.4 0-6.4 0T4 38Z" fill="#f6f4ff"/>
  <path d="M28 7.5A16 16 0 0 1 36 20v18q-3 ${4 + wave}-6.4 0 2-16-1.6-30.5Z" fill="#d6d1f4"/>
  ${eye(14, 20, 1.1)}${eye(25, 20, 1.1)}<ellipse cx="19.5" cy="28" rx="2.6" ry="3.2" fill="${INK}"/>
  <ellipse cx="9" cy="26" rx="2.6" ry="1.5" fill="#ffb6cb"/><ellipse cx="30" cy="26" rx="2.6" ry="1.5" fill="#ffb6cb"/>`
draw('ghost', 40, 44, ghost(0))
animate('ghost-float', 2, i => draw(`ghost-float-${i}`, 40, 44, ghost(i ? -7 : 0)))

const bee = (/** @type {number} */ up) => `<ellipse cx="19" cy="${up ? 6 : 10}" rx="6" ry="${up ? 7 : 4}" fill="#e6ecff" opacity=".95" transform="rotate(-18 19 9)"/>
  <rect x="5" y="9" width="30" height="20" rx="10" fill="#ffcf3f"/><path d="M13 9.3h5v19.4h-5ZM22.5 9h4.5v20h-4.5Z" fill="${INK}"/><path d="M5 19l-4 1.5 4 1.5Z" fill="${INK}"/>${eye(31, 17, 0.8)}`
animate('bee-fly', 2, i => draw(`bee-fly-${i}`, 38, 32, bee(1 - i)))
draw('bee', 38, 32, bee(1))

const blade = Array.from({ length: 10 }, (_, i) => `<path d="M32 2 41 14H23Z" transform="rotate(${i * 36} 32 32)" fill="#8f96c9"/>`).join('')
draw('saw', 64, 64, `${blade}<circle cx="32" cy="32" r="21" fill="#b9bfe8"/><circle cx="32" cy="32" r="14" fill="#8f96c9"/><circle cx="32" cy="32" r="5" fill="${INK}"/>`)
draw('spikes', 32, 18, `<path d="M0 18 5.3 2 10.7 18ZM10.7 18 16 2l5.3 16ZM21.3 18 26.7 2 32 18Z" fill="#b9bfe8"/><path d="M5.3 2 10.7 18H6.5ZM16 2l5.3 16h-4.2ZM26.7 2 32 18h-4.2Z" fill="#8f96c9"/>`)

// ---------------------------------------------------------------- To pick up

const coin = (/** @type {number} */ s) => `<g transform="translate(12 12) scale(${s} 1)"><circle r="8" fill="none" stroke="#e39a17" stroke-width="7"/><circle cy="-.8" r="8" fill="none" stroke="#ffcf3f" stroke-width="5.4"/><path d="M-6.8-5.5a8.5 8.5 0 0 1 5-3.6" fill="none" stroke="#fff3bf" stroke-width="2" stroke-linecap="round"/></g>`
draw('coin', 24, 24, coin(1))
animate('coin-spin', 6, i => draw(`coin-spin-${i}`, 24, 24, coin([1, 0.75, 0.35, 0.12, 0.35, 0.75][i])))
draw('gem', 28, 24, `<path d="M7 1h14l7 8-14 15L0 9Z" fill="#2fd6c3"/><path d="M0 9h28L14 24Z" fill="#1fb3a6"/><path d="m9 9 5 15 5-15Z" fill="#6ff0e0"/><path d="m7 1 2 8 5-8 5 8 2-8Z" fill="#a4faee" opacity=".7"/>`)
draw('heart', 28, 26, `<path d="M14 25C4 18 1 13 1 8.3A6.9 6.9 0 0 1 14 5a6.9 6.9 0 0 1 13 3.3C27 13 24 18 14 25Z" fill="#ff4d6d"/><path d="M27 8.3C27 13 24 18 14 25c-3-2.1-5.4-4-7.3-5.9C17 19 24 14 25.5 3.8A7 7 0 0 1 27 8.3Z" fill="#d92f55"/><path d="M5.3 9q.2-3 3-3.9" fill="none" stroke="#ffb0bf" stroke-width="2.2" stroke-linecap="round"/>`)
draw('heart-empty', 28, 26, `<path d="M14 23.3C5 17 2.5 12.5 2.5 8.3A5.4 5.4 0 0 1 14 7a5.4 5.4 0 0 1 11.5 1.3c0 4.2-2.5 8.7-11.5 15Z" fill="#2a2352" fill-opacity=".25" stroke="#2a2352" stroke-opacity=".45" stroke-width="2.4"/>`)
const star = 'M16 1.5l4.5 9.3 10 1.4-7.3 7.1 1.8 10.2L16 24.7l-9 4.8 1.8-10.2L1.5 12.2l10-1.4Z'
draw('star', 32, 32, `<path d="${star}" fill="#ffd84d" stroke="#ffd84d" stroke-width="2.5" stroke-linejoin="round"/><path d="M16 24.7l-9 4.8 1.8-10.2q12 1 17-8.5l4.7 1.4-7.3 7.1 1.8 10.2Z" fill="#f5b52a"/>${eye(12.5, 15, 0.7)}${eye(19.5, 15, 0.7)}`)
draw('key', 34, 18, `<path d="M15 6.5h18v5h-3v5h-4.5v-5H22v3h-4v-3h-3Z" fill="#f5b52a"/><circle cx="9" cy="9" r="6" fill="none" stroke="#ffcf3f" stroke-width="5"/>`)
draw('apple', 26, 28, `<path d="M13 8q0-4 2-6" fill="none" stroke="#7a4b3a" stroke-width="2.4" stroke-linecap="round"/><path d="M15 5q3-4.5 8-3-1.5 5-8 3Z" fill="#4fd08a"/><path d="M13 9Q7 5.5 3.5 9.5C0 14 3 26 9 27.5q2 .3 4-.8 2 1.1 4 .8C23 26 26 14 22.5 9.5 19 5.5 13 9 13 9Z" fill="#ff5a5f"/><path d="M22.5 9.5C26 14 23 26 17 27.5q-2 .3-4-.8c7-2 9-10 8-18.5.5.3 1 .7 1.5 1.3Z" fill="#dc3d4c"/><path d="M5.5 14q0-3 2.3-4" fill="none" stroke="#ffb3b0" stroke-width="2" stroke-linecap="round"/>`)

// ---------------------------------------------------------------- Things of a level

draw('crate', 40, 40, `<rect width="40" height="40" rx="5" fill="#b9773a"/><rect x="1" y="1" width="38" height="35" rx="4.5" fill="#dfa25c"/><path d="M7 7h26v23H7Z" fill="#c98846"/><path d="m7 24.5 19.5-17.5H33v5.5L13.5 30H7Z" fill="#e9b574"/>`)
draw('stone', 40, 40, `<rect width="40" height="40" rx="7" fill="#6d73ad"/><rect x="1" y="1" width="38" height="34" rx="6.5" fill="#9197cf"/><path d="M8 11h9M25 26h8" stroke="#b3b8e6" stroke-width="3" stroke-linecap="round"/><path d="M27 10h4M9 25h5" stroke="#7a80ba" stroke-width="3" stroke-linecap="round"/>`)
draw('grass', 40, 40, `<path d="M0 0h40v40H0Z" fill="#9c6b62"/><path d="M9 24h7M25 32h6M29 21h3M4 34h4" stroke="#835550" stroke-width="3.5" stroke-linecap="round"/><path d="M0 0h40v11q-3.3 5-6.7 0t-6.7 0-6.6 0-6.7 0-6.7 0T0 11Z" fill="#46b56c"/><path d="M0 0h40v7q-3.3 4-6.7 0t-6.7 0-6.6 0-6.7 0-6.7 0T0 7Z" fill="#66d583"/>`)
const tufts = Array.from({ length: 96 }, () => '-6.7 0').join('t')
draw('ground', 640, 40, `<path d="M0 0h640v40H0Z" fill="#9c6b62"/>${Array.from({ length: 34 }, (_, i) => `<path d="M${(i * 19 + scatter(i, 5) * 8).toFixed(1)} ${(19 + scatter(i, 6) * 17).toFixed(1)}h${(3 + scatter(i, 7) * 5).toFixed(1)}" stroke="#835550" stroke-width="3.5" stroke-linecap="round"/>`).join('')}<path d="M0 0h640v11q-3.3 5-6.7 0t${tufts}V0Z" fill="#46b56c"/><path d="M0 0h640v7q-3.3 4-6.7 0t${tufts}V0Z" fill="#66d583"/>`)
draw('soil', 40, 40, `<path d="M0 0h40v40H0Z" fill="#9c6b62"/><path d="M8 9h7M25 16h6M12 28h4M28 32h7" stroke="#835550" stroke-width="3.5" stroke-linecap="round"/>`)
draw('platform', 120, 20, `<rect width="120" height="20" rx="10" fill="#46b56c"/><path d="M0 9q6 6 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0q0 11-10 11H10Q0 20 0 9Z" fill="#9c6b62"/><rect x="1" width="118" height="9" rx="4.5" fill="#66d583"/>`)
draw('cloud', 90, 44, `<path d="M20 44a15 15 0 0 1-2-29.8A20 20 0 0 1 54 9a16 16 0 0 1 21 11 12 12 0 0 1 1 24Z" fill="#fff"/><path d="M5 34q36 8 82-3a12 12 0 0 1-11 13H20A15 15 0 0 1 5 34Z" fill="#e2e6ff"/>`)
draw('tree', 72, 96, `<path d="M31 60h10l3 36H28Z" fill="#9c6b62"/><path d="M37 60h4l3 36h-8Z" fill="#835550"/><path d="M36 2a22 22 0 0 1 21 16 20 20 0 0 1 4 37 24 24 0 0 1-50 0 20 20 0 0 1 4-37A22 22 0 0 1 36 2Z" fill="#46b56c"/><path d="M36 2a22 22 0 0 1 21 16q6 3.5 8 9-7 23-31 22T8 31q2-9 7-13A22 22 0 0 1 36 2Z" fill="#66d583"/><path d="M22 20q3-7 9-9M19 32q1-3 3-4.5" fill="none" stroke="#a5efb3" stroke-width="3.5" stroke-linecap="round"/>`)
for (const [name, petal, dark] of [['flower', '#ff7da6', '#e8558a'], ['flower-blue', '#7d9bff', '#5a78ea'], ['flower-white', '#ffffff', '#dcdff8']]) {
  draw(name, 28, 40, `<path d="M14 16v24" stroke="#33a35d" stroke-width="3"/><path d="M14 33q7-1 9-7-8 0-9 7Z" fill="#46b56c"/>${[0, 72, 144, 216, 288].map(a => `<ellipse cx="14" cy="6.5" rx="5" ry="6" fill="${a > 100 && a < 250 ? dark : petal}" transform="rotate(${a} 14 14)"/>`).join('')}<circle cx="14" cy="14" r="4.6" fill="#ffcf3f"/>`)
}
draw('door', 48, 64, `<path d="M0 64V24a24 24 0 0 1 48 0v40Z" fill="#6d73ad"/><path d="M6 64V24a18 18 0 0 1 36 0v40Z" fill="#c98846"/><path d="M15 64V9.5M24 64V6M33 64V9.5" stroke="#b9773a" stroke-width="2"/><circle cx="35" cy="38" r="3" fill="none" stroke="#ffcf3f" stroke-width="2.4"/>`)
draw('door-open', 48, 64, `<path d="M0 64V24a24 24 0 0 1 48 0v40Z" fill="#6d73ad"/><path d="M6 64V24a18 18 0 0 1 36 0v40Z" fill="${INK}"/><path d="M6 64V24A18 18 0 0 1 15 8.5V64Z" fill="#c98846"/>`)
draw('chest', 56, 32, `<path d="M2 0h52v28q0 4-4 4H6q-4 0-4-4Z" fill="#c98846"/><path d="M2 22h52v6q0 4-4 4H6q-4 0-4-4Z" fill="#b9773a"/><path d="M8 0h6v32H8ZM42 0h6v32h-6Z" fill="#f5b52a"/><circle cx="28" cy="7" r="5" fill="#ffcf3f"/><circle cx="28" cy="7" r="2" fill="${INK}"/>`)
draw('chest-lid', 60, 22, `<path d="M0 22V16A16 16 0 0 1 16 0h28a16 16 0 0 1 16 16v6Z" fill="#dfa25c"/><path d="M0 22v-6h60v6Z" fill="#c98846"/><path d="M10 22V1.5q3-1.4 6-1.5v22ZM44 22V0q3 .1 6 1.5V22Z" fill="#ffcf3f"/>`)
draw('flag', 36, 72, `<path d="M4 4v68" stroke="#d6d1f4" stroke-width="5" stroke-linecap="round"/><path d="M7 6q14-6 28 2-5 8 0 16-14-6-28 1Z" fill="#5a5fff"/><circle cx="19" cy="14.5" r="4" fill="none" stroke="#fff" stroke-width="2.6"/>`)
draw('bomb', 32, 38, `<path d="M20 9q1-6 7-6" fill="none" stroke="#c98846" stroke-width="2.6" stroke-linecap="round"/><path d="m27 0 1.2 2.2L31 3l-2.8.9L27 6.5l-1-2.6L23.5 3 26 2.2Z" fill="#ffcf3f"/><rect x="13" y="7" width="9" height="6" rx="2" fill="#4b4486"/><circle cx="16" cy="24" r="14" fill="${INK}"/><path d="M7 21q1.5-6 7-7.5" fill="none" stroke="#7a72bd" stroke-width="3" stroke-linecap="round"/>`)
draw('radio', 60, 48, `<path d="M42 12 53 1" stroke="#8f96c9" stroke-width="3" stroke-linecap="round"/><rect y="10" width="60" height="38" rx="9" fill="#d8407a"/><rect y="10" width="60" height="33" rx="9" fill="#ff6f9f"/><circle cx="19" cy="27" r="11" fill="${INK}"/><circle cx="19" cy="27" r="5.5" fill="none" stroke="#ffcf3f" stroke-width="2.6"/><rect x="36" y="17" width="17" height="8" rx="2.5" fill="#fff3bf"/><circle cx="39.5" cy="33.5" r="3" fill="#fff"/><circle cx="49.5" cy="33.5" r="3" fill="#fff"/>`)

// ---------------------------------------------------------------- Breakout, space

for (const [name, color, dark, light] of [['red', '#ff5a6e', '#d63a58', '#ffa3ab'], ['orange', '#ff9d2e', '#e07a17', '#ffcb8a'], ['green', '#4fd08a', '#33aa6d', '#a1eec4'], ['blue', '#5b8cff', '#3f6ae6', '#a9c4ff'], ['purple', '#a374ff', '#7f4fe0', '#cfb5ff']])
  draw(`brick-${name}`, 56, 20, `<rect width="56" height="20" rx="6" fill="${dark}"/><rect width="56" height="16.5" rx="6" fill="${color}"/><path d="M7 5h12" stroke="${light}" stroke-width="2.6" stroke-linecap="round"/>`)
draw('paddle', 90, 18, `<rect width="90" height="18" rx="9" fill="#c9cdf2"/><rect width="90" height="14" rx="7" fill="#fff"/><rect width="18" height="18" rx="9" fill="#ff9d2e"/><rect x="72" width="18" height="18" rx="9" fill="#ff9d2e"/>`)
draw('ball', 20, 20, `<circle cx="10" cy="10" r="10" fill="#ffcf3f"/>${shade(10, 10, 10, '#f5b52a')}<circle cx="6.8" cy="6.3" r="2" fill="#fff3bf"/>`)
draw('ship', 48, 36, `<path d="M4 8q14 0 20 6v8q-6 6-20 6l5-10Z" fill="#5a5fff"/><path d="M8 18q0-9 18-10 14 0 21 10-7 10-21 10Q8 27 8 18Z" fill="#fff"/><path d="M8 18q0 9 18 10 14 0 21-10-18 4-39 0Z" fill="#cfd3f7"/><circle cx="30" cy="16" r="6" fill="#5b8cff"/><circle cx="30" cy="16" r="6" fill="none" stroke="#8f96c9" stroke-width="2"/><path d="M27 14.5q1-2 3-2.2" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/>`)
draw('flame', 22, 16, `<path d="M22 0q-14 1-22 8 8 7 22 8Z" fill="#ff7a3d"/><path d="M22 4q-7 .5-12 4 5 3.5 12 4Z" fill="#ffd84d"/>`)
draw('rocket', 40, 18, `<path d="M8 1 2 0l3 9-3 9 6-1Z" fill="#ff5a6e"/><path d="M6 3h18q10 1 16 6-6 5-16 6H6Z" fill="#fff"/><path d="M6 9h34q-6 5-16 6H6Z" fill="#cfd3f7"/><path d="M31 4.3Q36 6 40 9q-4 3-9 4.7Z" fill="#ff5a6e"/><circle cx="20" cy="8.5" r="3" fill="#5b8cff"/>`)
draw('bullet', 18, 10, `<rect width="18" height="10" rx="5" fill="#ff9d2e"/><rect x="4" y="2.5" width="12" height="5" rx="2.5" fill="#fff3bf"/>`)
draw('ufo', 52, 32, `<path d="M13 16a13 13 0 0 1 26 0Z" fill="#a4faee"/><path d="M29 3.5A13 13 0 0 1 39 16h-8Z" fill="#6ff0e0"/><g transform="translate(6.5 1.5) scale(.8)">${eye(20, 13, 0.9)}${eye(28, 13, 0.9)}</g><path d="M0 21q4-8 26-8t26 8q-4 9-26 9T0 21Z" fill="#a374ff"/><path d="M0 21q26 7 52 0-4 9-26 9T0 21Z" fill="#7f4fe0"/><circle cx="12" cy="20" r="2.3" fill="#ffd84d"/><circle cx="26" cy="21.5" r="2.3" fill="#ffd84d"/><circle cx="40" cy="20" r="2.3" fill="#ffd84d"/>`)
draw('rock', 48, 46, `<path d="M13 3 33 0l13 12 2 18-12 13-20 3L3 34 0 16Z" fill="#8a82b8"/><path d="M48 30 36 43l-20 3L3 34q24 4 43-22Z" fill="#6c639c"/><ellipse cx="17" cy="16" rx="6" ry="5" fill="#6c639c"/><ellipse cx="32" cy="12" rx="3" ry="2.5" fill="#6c639c"/><ellipse cx="28" cy="31" rx="4.5" ry="3.5" fill="#574e87"/>`)
draw('sun', 80, 80, `${Array.from({ length: 12 }, (_, i) => `<path d="M40 1l5 11H35Z" fill="#ffb23e" transform="rotate(${i * 30} 40 40)"/>`).join('')}<circle cx="40" cy="40" r="27" fill="#ffd84d"/>${shade(40, 40, 27, '#ffc02e')}${eye(33, 37, 1.3)}${eye(48, 37, 1.3)}<path d="M36 46q4.5 4 9 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`)
draw('planet', 40, 40, `<circle cx="20" cy="20" r="17" fill="#5b8cff"/>${shade(20, 20, 17, '#3f6ae6')}<path d="M9 12q7-4 11 1t-5 8-9-1ZM24 24q6-3 9 0-2 6-7 7Z" fill="#66d583"/>`)
draw('moon', 20, 20, `<circle cx="10" cy="10" r="9" fill="#e8e6fb"/>${shade(10, 10, 9, '#c3bfe6')}<circle cx="8" cy="8" r="2" fill="#c3bfe6"/>`)
draw('cannon', 56, 32, `<rect x="24" y="8" width="32" height="13" rx="4" fill="#4b4486"/><rect x="49" y="5.5" width="7" height="18" rx="3" fill="${INK}"/><circle cx="20" cy="16" r="16" fill="#5b8cff"/>${shade(20, 16, 16, '#3f6ae6')}<circle cx="20" cy="16" r="5.5" fill="none" stroke="#a9c4ff" stroke-width="3"/>`)
draw('puff', 24, 24, `<circle cx="12" cy="12" r="11" fill="#fff"/>${shade(12, 12, 11, '#dfe3ff')}`)
draw('spark', 16, 16, `<path d="M8 0q1 7 8 8-7 1-8 8-1-7-8-8 7-1 8-8Z" fill="#ffe27a"/>`)
draw('leaf', 16, 12, `<path d="M0 10Q2 0 16 0 14 12 0 10Z" fill="#66d583"/><path d="M0 10Q8 7 16 0 14 12 0 10Z" fill="#46b56c"/>`)
draw('snow', 12, 12, `<circle cx="6" cy="6" r="6" fill="#fff"/>${shade(6, 6, 6, '#dfe3ff')}`)

// ---------------------------------------------------------------- Behind the game, 640 by 360

const stars = Array.from({ length: 80 }, (_, i) => `<circle cx="${(scatter(i, 1) * 640).toFixed(1)}" cy="${(scatter(i, 2) * 360).toFixed(1)}" r="${[0.8, 1.2, 1.8][i % 3]}" fill="#fff" opacity="${[0.35, 0.6, 0.9][i % 3]}"/>`).join('')
draw('day', 640, 360, `<path d="M0 0h640v360H0Z" fill="#c6d6ff"/><g fill="#dde6ff"><path d="M60 92a16 16 0 0 1 2-32 24 24 0 0 1 44-6 18 18 0 0 1 24 14 12 12 0 0 1 0 24ZM430 70a13 13 0 0 1 1-26 20 20 0 0 1 37-5 15 15 0 0 1 20 12 10 10 0 0 1 0 19Z"/></g><path d="M0 256C70 190 130 200 200 232S330 250 400 214 540 170 640 222V360H0Z" fill="#b1c2fb"/><path d="M0 304C90 256 150 262 240 286S400 300 470 272 590 262 640 280V360H0Z" fill="#9db0f6"/>`)
draw('night', 640, 360, `<path d="M0 0h640v360H0Z" fill="#251f52"/>${stars}<path d="M0 270C70 210 130 220 200 250S330 266 400 232 540 192 640 240V360H0Z" fill="#322b69"/><path d="M0 316C90 270 150 276 240 298S400 312 470 286 590 276 640 292V360H0Z" fill="#3d3580"/>`)
draw('space', 640, 360, `<path d="M0 0h640v360H0Z" fill="#1d1846"/><path d="M0 250Q180 120 330 190T640 60v130Q470 220 340 280T0 360Z" fill="#2a2262"/>${stars}`)
draw('meadow', 640, 360, `<path d="M0 0h640v360H0Z" fill="#8fdc98"/>${Array.from({ length: 46 }, (_, i) => `<path d="M${(scatter(i, 3) * 620 + 6).toFixed(1)} ${(scatter(i, 4) * 340 + 12).toFixed(1)}q2-7 4 0 3-6 4 1" fill="none" stroke="#6fc87f" stroke-width="2.6" stroke-linecap="round"/>`).join('')}`)
draw('floor', 640, 360, `<path d="M0 0h640v360H0Z" fill="#b9bfe8"/>${Array.from({ length: 144 }, (_, i) => (Math.floor(i / 16) + i) % 2 ? `<path d="M${(i % 16) * 40} ${Math.floor(i / 16) * 40}h40v40h-40Z" fill="#adb4e2"/>` : '').join('')}`)
