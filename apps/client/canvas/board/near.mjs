/** Which links are worth drawing: those near what is on screen. Every link drawn is asked at each step of a drag. */

const MARGIN = .5
// A link leaves to the right and arrives from the left, so one that runs backwards swings out by up to this much.
const swing = distance => distance >= 0 ? distance / 2 : 6.25 * Math.sqrt(-distance)

/** @returns {{ left: number, top: number, right: number, bottom: number, zoom: number }} The part of the board on screen, in its own units, with half a screen around it. */
export function areaOf({ x, y, zoom }, width, height, margin = MARGIN) {
  return { left: (-x - width * margin) / zoom, top: (-y - height * margin) / zoom, right: (width * (1 + margin) - x) / zoom, bottom: (height * (1 + margin) - y) / zoom, zoom }
}

/** @returns {boolean} Whether the area still covers the screen and is not far larger than it. */
export function covers(area, view, width, height) {
  const seen = areaOf(view, width, height, 0)
  return seen.left >= area.left && seen.top >= area.top && seen.right <= area.right && seen.bottom <= area.bottom && view.zoom < area.zoom * 2
}

/**
 * @param {object[]} edges
 * @param {(id: string) => { x: number, y: number, w: number, h: number } | undefined} boxOf Where a node is on the board.
 * @param {ReturnType<typeof areaOf>} area
 * @returns {object[]} The links whose curve can reach into the area. One whose ends are not known stays.
 */
export function nearEdges(edges, boxOf, area) {
  return edges.filter(edge => {
    const from = boxOf(edge.source)
    const to = boxOf(edge.target)
    if (!from || !to) return true
    const start = from.x + from.w
    const out = swing(to.x - start)
    const [y1, y2] = [from.y + from.h / 2, to.y + to.h / 2]
    return Math.min(start, to.x - out) <= area.right && Math.max(to.x, start + out) >= area.left && Math.min(y1, y2) <= area.bottom && Math.max(y1, y2) >= area.top
  })
}
