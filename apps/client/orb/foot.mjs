/** Where the ball stands: at the lower right of the window, on every page at the same place that has the width for it. */
import { useLayoutEffect, useState } from 'react'

/** Its middle lies on the line of the canvas's bar, 46 px over the edge of the window, and it is 24 px from the right. */
const LINE = 46, GAP = 12
export const SIDE = 24
/** What stands at the foot of a page, in its middle. Where one of these reaches under the ball, the ball goes over it. */
const FEET = '.board-bar, .wn-box, .canvas-dock .pc-composer'

/**
 * @param {{ right: number, bottom: number, height: number }} room
 * @param {{ left: number, right: number, top: number, bottom: number, width: number }[]} feet
 * @param {number} size The ball's.
 * @returns {number} How far the ball is from the lower edge of the room.
 */
export function footOf(room, feet, size) {
  const left = room.right - SIDE - size - GAP
  let bottom = LINE - size / 2
  for (const foot of feet) {
    if (foot.width && foot.right > left && foot.left < room.right && foot.bottom > room.bottom - bottom - size) bottom = Math.max(bottom, room.bottom - foot.top + GAP)
  }
  return Math.min(bottom, room.height - size - GAP)
}

/** @param {{ current: HTMLElement }} layer Lies over the pages. @param {number} size @param {boolean} on Whether there is a ball to place. */
export function useFoot(layer, size, on) {
  const [bottom, setBottom] = useState(LINE - size / 2)
  useLayoutEffect(() => {
    if (!on) return
    const room = layer.current.parentElement
    let frame = 0
    const place = () => {
      frame = 0
      const feet = [...room.querySelectorAll(FEET)]
      feet.forEach(foot => sized.observe(foot))
      setBottom(footOf(room.getBoundingClientRect(), feet.map(foot => foot.getBoundingClientRect()), size))
    }
    const soon = () => { frame ||= requestAnimationFrame(place) }
    const sized = new ResizeObserver(soon), changed = new MutationObserver(soon)
    sized.observe(room)
    changed.observe(room, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'data-open', 'data-split'] })
    place()
    return () => { cancelAnimationFrame(frame); sized.disconnect(); changed.disconnect() }
  }, [size, on])
  return bottom
}
