/** Where the newest results of a canvas stand on the home page's stage: one large, up to two smaller ones beside it. */

const GAP = 8
const SMALLER = 0.618
// Clear of the project's name above and of the composer that overlaps the lower edge.
const FREE = { top: 54, bottom: 44, side: 24 }
// A longer strip is cropped instead of drawn as a sliver.
const RATIO = { least: 0.5, most: 2.4 }

/** Width the large picture is read at. The smaller ones take half of it, which Vora signs along with the preview. */
export const stageWidth = density => density > 1 ? 1024 : 512

/** @param {{ type: string, asset: object | null, width: number | null, height: number | null }} node */
export function ratioOf(node) {
  if (node.type === 'text') return 4 / 3
  if (!node.asset || !node.width || !node.height) return 1
  return Math.min(RATIO.most, Math.max(RATIO.least, node.width / node.height))
}

/** All in one row, the smaller ones centred on the large one. */
function inRow([first, ...others], room) {
  const units = others.reduce((sum, ratio) => sum + ratio * SMALLER, first)
  const height = Math.min(room.height, (room.width - GAP * others.length) / units)
  let left = height * first
  const boxes = [{ x: 0, y: 0, width: left, height }]
  for (const ratio of others) {
    const small = height * SMALLER
    boxes.push({ x: left + GAP, y: (height - small) / 2, width: small * ratio, height: small })
    left += GAP + small * ratio
  }
  return { boxes, width: left, height }
}

/** The two smaller ones above each other, as tall together as the large one. */
function inColumn([first, upper, lower], room) {
  // Both have one width, which grows by `share` for every pixel the pair is tall.
  const share = upper * lower / (upper + lower)
  if (share > first) return null
  const height = Math.min(room.height, (room.width - GAP + GAP * share) / (first + share))
  const width = (height - GAP) * share
  const x = height * first + GAP
  return { height, width: x + width, boxes: [
    { x: 0, y: 0, width: height * first, height },
    { x, y: 0, width, height: width / upper },
    { x, y: width / upper + GAP, width, height: width / lower },
  ] }
}

/**
 * @param {number[]} ratios Width by height of each result, newest first.
 * @param {{ width: number, height: number }} stage Size of the stage.
 * @returns {{ x: number, y: number, width: number, height: number }[]} A box for each, in the arrangement that draws the first larger.
 */
export function arrange(ratios, stage) {
  if (!ratios.length) return []
  const room = { width: Math.max(80, stage.width - FREE.side * 2), height: Math.max(80, stage.height - FREE.top - FREE.bottom) }
  const row = inRow(ratios, room)
  const column = ratios.length === 3 ? inColumn(ratios, room) : null
  const chosen = column && column.height > row.height ? column : row
  const left = FREE.side + (room.width - chosen.width) / 2
  const top = FREE.top + (room.height - chosen.height) / 2
  return chosen.boxes.map(box => ({ ...box, x: left + box.x, y: top + box.y }))
}

// Pixels in one line, for mice that report lines instead of pixels.
const LINE = 32

/**
 * How far a wheel turned over the strip of projects moves it sideways.
 * @param {WheelEvent} event
 * @param {{ scrollLeft: number, clientWidth: number, scrollWidth: number }} strip
 * @returns {number} Pixels; 0 leaves the event to the browser: a sideways swipe, a zoom, a page already scrolling, or no way left to go.
 */
export function sideways({ deltaX, deltaY, deltaMode, ctrlKey, cancelable }, { scrollLeft, clientWidth, scrollWidth }) {
  if (ctrlKey || !cancelable || Math.abs(deltaX) >= Math.abs(deltaY)) return 0
  if (deltaY > 0 ? scrollLeft + clientWidth >= scrollWidth - 1 : scrollLeft <= 1) return 0
  return deltaY * [1, LINE, clientWidth][deltaMode]
}
