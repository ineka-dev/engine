import type { Box, Frame, Rect } from '../src/lib/layout'
import { describe, expect, it } from 'vitest'
import { arrange, findPlace, isOver, MARGIN, snapMove, snapResize, toFrame, toRect } from '../src/lib/layout'

const limits = { minWidth: 200, minHeight: 120, maxWidth: 600 }
const page = { width: 1400, height: 900 }
const box = (id: string, frame: Partial<Frame>, rest: Partial<Box> = {}): Box => ({ id, limits, frame: { side: 'left', x: MARGIN, edge: 'top', y: MARGIN, width: 300, height: 300, ...frame }, ...rest })
const rect = (left: number, top: number, width: number, height: number): Rect => ({ left, top, width, height })
const isInside = (r: Rect, { width, height }: { width: number, height: number }): boolean => r.left >= MARGIN && r.top >= MARGIN && r.left + r.width <= width - MARGIN && r.top + r.height <= height - MARGIN

describe('a window alone', () => {
  it('belongs to the closest corner, inside the margins', () => {
    expect(toFrame(rect(20, 100, 200, 100), page)).toEqual({ side: 'left', x: 20, edge: 'top', y: 100 })
    expect(toFrame(rect(-500, 5000, 200, 100), page)).toEqual({ side: 'left', x: MARGIN, edge: 'bottom', y: MARGIN })
  })

  it('goes back to the same place from its frame', () => {
    for (const r of [rect(40, 60, 300, 200), rect(1000, 500, 300, 200)])
      expect(toRect({ ...toFrame(r, page), width: r.width, height: r.height }, page, limits)).toEqual(r)
  })

  it('gets smaller before it moves, when the page does', () => {
    const { frame } = box('a', { x: 100, width: 400 })
    expect(toRect(frame, { width: 450, height: 900 }, limits)).toMatchObject({ left: 100, width: 338 })
    expect(toRect(frame, { width: 260, height: 900 }, limits)).toMatchObject({ left: 48, width: 200 })
    expect(toRect(frame, page, limits)).toMatchObject({ left: 100, width: 400 })
  })

  it('fills the page whatever its size', () => {
    const { frame } = box('a', { isHeightFilled: true })
    expect(toRect(frame, { width: 800, height: 500 }, limits)).toMatchObject({ top: MARGIN, height: 476 })
  })
})

describe('windows together', () => {
  const top = box('top', { height: 360 })
  const bottom = box('bottom', { edge: 'bottom', height: 240 })

  it('make room for each other in a small page, and take it back', () => {
    const small = arrange([top, bottom], { width: 1400, height: 500 })
    const [a, b] = [small.get('top')!, small.get('bottom')!]
    expect(b.top - (a.top + a.height)).toBe(MARGIN)
    expect(a.top).toBe(MARGIN)
    expect(b.top + b.height).toBe(500 - MARGIN)
    expect(arrange([top, bottom], page).get('top')!.height).toBe(360)
  })

  it('share the width when they are side by side', () => {
    const rects = arrange([box('a', { width: 500 }), box('b', { side: 'right', width: 300 })], { width: 700, height: 900 })
    const [a, b] = [rects.get('a')!, rects.get('b')!]
    expect(b.left - (a.left + a.width)).toBe(MARGIN)
    expect(Math.min(a.width, b.width)).toBeGreaterThanOrEqual(200)
  })

  it('stay over each other when it was meant', () => {
    const rects = arrange([box('a', { height: 700, over: ['b'] }), box('b', { edge: 'bottom', height: 700 })], page)
    expect(rects.get('a')!.height).toBe(700)
    expect(rects.get('b')!.height).toBe(700)
  })

  it('do not move while one of them is dragged', () => {
    const rects = arrange([top, box('bottom', { edge: 'bottom', height: 800 })], page, 'bottom')
    expect(rects.get('top')!.height).toBe(360)
  })

  it('leave the toolbar in sight', () => {
    const toolbar = box('toolbar', { side: 'center', edge: 'bottom', width: 400, height: 36 }, { isRigid: true })
    const rects = arrange([toolbar, box('a', { isHeightFilled: true }), box('b', { side: 'right', edge: 'bottom' })], { width: 700, height: 700 })
    for (const id of ['a', 'b'])
      expect(rects.get(id)!.top + rects.get(id)!.height).toBe(700 - MARGIN - 36 - MARGIN)
    expect(rects.get('a')!.top).toBe(MARGIN)

    const middle = { ...toolbar, frame: { ...toolbar.frame, y: 300 } }
    expect(arrange([middle, box('a', { isHeightFilled: true })], { width: 700, height: 700 }).get('a')!.height).toBe(700 - 2 * MARGIN)
  })

  it('never leave any page, whatever its size', () => {
    const boxes = [top, bottom, box('right', { side: 'right', height: 640 })]
    for (let width = 320; width <= 1600; width += 80) {
      for (let height = 320; height <= 1000; height += 40) {
        const size = { width, height }
        const rects = arrange(boxes, size)
        for (const r of rects.values())
          expect(isInside(r, size), `${width}×${height}`).toBe(true)
        expect(isOver(rects.get('top')!, rects.get('bottom')!), `${width}×${height}`).toBe(false)
      }
    }
  })

  it('open in the closest free place', () => {
    const others = [rect(12, 12, 300, 400)]
    expect(findPlace(rect(12, 12, 300, 200), others, page)).toEqual(rect(324, 12, 300, 200))
    expect(findPlace(rect(12, 12, 300, 200), [rect(12, 12, 1376, 876)], page)).toBeNull()
  })
})

describe('sticking', () => {
  const other = rect(400, 100, 300, 300)

  it('sticks to the page, and next to another window with the same gap', () => {
    expect(snapMove(rect(18, 700, 200, 100), [], page).rect.left).toBe(MARGIN)
    const { rect: next, guides } = snapMove(rect(720, 104, 200, 100), [other], page)
    expect(next).toEqual(rect(712, 100, 200, 100))
    // Only what is aligned is shown.
    expect(guides).toEqual([{ axis: 'y', at: 100 }])
  })

  it('does not stick with the key held, but stays in the page', () => {
    expect(snapMove(rect(18, 104, 200, 100), [other], page, true).rect).toEqual(rect(18, 104, 200, 100))
    expect(snapMove(rect(-50, 104, 200, 100), [other], page, true).rect.left).toBe(MARGIN)
  })

  it('resizes one edge and leaves the opposite one', () => {
    const start = rect(100, 100, 280, 200)
    expect(snapResize(start, { x: 'left' }, { x: -30, y: 50 }, limits, [], page).rect).toEqual(rect(70, 100, 310, 200))
    expect(snapResize(start, { x: 'right', y: 'bottom' }, { x: 5, y: 95 }, limits, [other], page).rect).toEqual(rect(100, 100, 288, 300))
  })

  it('stops at its limits, from any side', () => {
    const start = rect(600, 300, 300, 200)
    expect(snapResize(start, { x: 'left' }, { x: 900, y: 0 }, limits, [], page).rect).toEqual(rect(700, 300, 200, 200))
    expect(snapResize(start, { x: 'left' }, { x: -900, y: 0 }, limits, [], page).rect).toEqual(rect(300, 300, 600, 200))
    expect(snapResize(start, { y: 'top' }, { x: 0, y: 900 }, limits, [], page).rect).toEqual(rect(600, 380, 300, 120))
    expect(snapResize(start, { y: 'bottom' }, { x: 0, y: 5000 }, limits, [], page).rect.height).toBe(900 - MARGIN - 300)
  })
})
