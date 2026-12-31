/** Where a small window stands and how large it is. It is told from the lower right corner, so it stays there when what it lies on changes size. */
export const LEAST = Object.freeze({ width: 340, height: 320 })
export const EDGE = 12
/** The sides and corners it is sized by. */
export const SIDES = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw']

/** @typedef {{ width: number, height: number, right: number, bottom: number }} Box */
/** @typedef {{ clientWidth: number, clientHeight: number }} Room */

const between = (least, value, most) => Math.max(least, Math.min(value, Math.max(least, most)))

/** @param {Box} box @param {Room} room @returns {Box} The box, moved and made smaller as far as it must be to lie in the room. */
export function fit(box, room) {
  const width = between(LEAST.width, box.width, room.clientWidth - 2 * EDGE), height = between(LEAST.height, box.height, room.clientHeight - 2 * EDGE)
  return { width, height, right: between(EDGE, box.right, room.clientWidth - width - EDGE), bottom: between(EDGE, box.bottom, room.clientHeight - height - EDGE) }
}

/**
 * One side is pulled; the one across from it stays.
 * @param {Box} from Where it was when the pull began.
 * @param {string} side One of `SIDES`.
 * @param {number} x @param {number} y How far the pointer went. @param {Room} room
 * @returns {Box}
 */
export function pull(from, side, x, y, room) {
  const next = { ...from }
  if (side.includes('w')) next.width = between(LEAST.width, from.width - x, room.clientWidth - from.right - EDGE)
  if (side.includes('e')) {
    next.width = between(LEAST.width, from.width + x, from.width + from.right - EDGE)
    next.right = from.right - (next.width - from.width)
  }
  if (side.includes('n')) next.height = between(LEAST.height, from.height - y, room.clientHeight - from.bottom - EDGE)
  if (side.includes('s')) {
    next.height = between(LEAST.height, from.height + y, from.height + from.bottom - EDGE)
    next.bottom = from.bottom - (next.height - from.height)
  }
  return next
}

/** @param {string | null | undefined} text What was kept. @returns {Box | null} */
export function readBox(text) {
  try {
    const box = JSON.parse(text)
    return ['width', 'height', 'right', 'bottom'].every(key => Number.isFinite(box[key])) ? box : null
  } catch { return null /* A stored value nobody can read is no value. */ }
}
