// @ts-check
// Draws the cast: `node art/build.mjs`. The files it writes are in the repository.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import { ANIMATIONS, CAST } from './cast.mjs'

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url))
/** Pixels of the image for one pixel of the game: games are drawn bigger than 640 by 360 on most screens. */
const SCALE = 2
const WIDTH = 1300
const GAP = 2

/** @type {Record<string, { frame: { x: number, y: number, w: number, h: number }, sourceSize: { w: number, h: number }, spriteSourceSize: { x: number, y: number, w: number, h: number } }>} */
const frames = {}
let [x, y, row] = [0, 0, 0]
let svg = ''
for (const [name, { width, height, svg: drawing }] of Object.entries(CAST).sort((a, b) => b[1].height - a[1].height)) {
  if (x + width > WIDTH) {
    x = 0
    y += row + GAP
    row = 0
  }
  svg += `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${drawing}</svg>`
  const [w, h] = [width * SCALE, height * SCALE]
  frames[name] = { frame: { x: x * SCALE, y: y * SCALE, w, h }, sourceSize: { w, h }, spriteSourceSize: { x: 0, y: 0, w, h } }
  x += width + GAP
  row = Math.max(row, height)
}
const size = { w: WIDTH * SCALE, h: Math.ceil(y + row) * SCALE }
const image = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${size.w}" height="${size.h}" viewBox="0 0 ${WIDTH} ${size.h / SCALE}">${svg}</svg>`).render().asPng()

mkdirSync(`${PUBLIC}sprites`, { recursive: true })
writeFileSync(`${PUBLIC}sprites/cast.png`, image)
writeFileSync(`${PUBLIC}sprites/cast.json`, `${JSON.stringify({ frames, animations: ANIMATIONS, meta: { image: 'cast.png', format: 'RGBA8888', size, scale: String(SCALE) } })}\n`)

// One file for each, for the pages of the site and for people who want a single one.
rmSync(`${PUBLIC}cast`, { recursive: true, force: true })
mkdirSync(`${PUBLIC}cast`)
for (const [name, { width, height, svg: drawing }] of Object.entries(CAST))
  writeFileSync(`${PUBLIC}cast/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${drawing.replace(/\n\s*/g, '')}</svg>\n`)
console.log(`${Object.keys(CAST).length} drawings, ${size.w}x${size.h}, ${Math.round(image.length / 1024)} kB`)
