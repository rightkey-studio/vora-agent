/** Where the companion stands: she is kept by the point between her feet, so another size leaves her standing there. */
import catalog from '../../../packages/companion/catalog.json' with { type: 'json' }

const { frame } = catalog
/** Height of a frame at 100%, in points. She fills most of it. */
const HEIGHT = 240
/** Room above the frame for the bubble over her head, and to either side for one beside it. */
const ABOVE = 110
const BESIDE = 272
/** Half of the widest bubble and a little air: closer to an edge of the screen it stands beside her. */
const HALF_BUBBLE = 132

/** @returns {{ height: number, width: number, window: { width: number, height: number }, foot: { x: number, y: number } }} Sizes at `scale` percent; `foot` is measured from the corner of the window. */
export function sizes(scale) {
  const height = Math.round(HEIGHT * scale / 100)
  const width = Math.round(height * frame.width / frame.height)
  const window = { width: width + 2 * BESIDE, height: height + ABOVE }
  return { height, width, window, foot: { x: Math.round(window.width / 2), y: Math.round(ABOVE + height * frame.foot[1] / frame.height) } }
}

/**
 * @param {{ x: number, y: number } | null} at Where she was left; null puts her in the lower right corner.
 * @param {number} scale
 * @param {{ x: number, y: number, width: number, height: number }} area Work area of the display she stands on.
 * @returns {{ at: { x: number, y: number }, bounds: object, side: 'above' | 'left' | 'right' }} A place where all of her is on the screen, and where her bubble has room.
 */
export function place(at, scale, area) {
  const { height, width, window, foot } = sizes(scale)
  const half = Math.round(width / 2)
  const tall = Math.round(height * frame.foot[1] / frame.height)
  const wanted = at ?? { x: area.x + area.width - Math.max(half + 24, HALF_BUBBLE + 8), y: area.y + area.height - 12 }
  const clamp = (value, least, most) => Math.round(Math.min(Math.max(value, least), Math.max(least, most)))
  // Her hair is not at the very top of the frame, so she may go a little further up than it.
  const stands = {
    x: clamp(wanted.x, area.x + half, area.x + area.width - half),
    y: clamp(wanted.y, area.y + Math.round(tall * .9), area.y + area.height),
  }
  const roomAbove = stands.y - tall - area.y >= ABOVE - 40
  const roomLeft = stands.x - area.x, roomRight = area.x + area.width - stands.x
  // Over her head the bubble is as wide as it needs; close to an edge of the screen it stands on the free side.
  const side = roomAbove && Math.min(roomLeft, roomRight) >= HALF_BUBBLE ? 'above' : roomLeft >= roomRight ? 'left' : 'right'
  return { at: stands, bounds: { x: stands.x - foot.x, y: stands.y - foot.y, ...window }, side }
}
