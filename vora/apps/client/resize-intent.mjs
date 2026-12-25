/** Tells a pointer that comes to a resize handle from one that only passes over it. */

// A pointer aiming at a 9px handle slows down on it. One on its way elsewhere, even along the handle, travels further than this between two samples.
const SAMPLE_MS = 80
const TRAVEL_PX = 6

/**
 * Keeps `data-intent` on the handle while the pointer means to use it: once it has slowed down there, or at once when it presses.
 * @param {HTMLElement} handle Resize handle.
 * @returns {() => void} Stops watching.
 */
export function watchResizeIntent(handle) {
  let timer, from, at
  const settle = on => {
    clearTimeout(timer)
    timer = undefined
    handle.toggleAttribute('data-intent', on)
  }
  const sample = () => {
    from = at
    timer = setTimeout(() => Math.hypot(at.x - from.x, at.y - from.y) <= TRAVEL_PX ? settle(true) : sample(), SAMPLE_MS)
  }
  const move = event => {
    at = { x: event.clientX, y: event.clientY }
    // A held button belongs to a text selection or a drag that started elsewhere.
    if (event.buttons) clearTimeout(timer), timer = undefined
    else if (timer === undefined && !handle.hasAttribute('data-intent')) sample()
  }
  const press = event => { if (event.button === 0) settle(true) }
  const leave = () => settle(false)
  const listeners = { pointerenter: move, pointermove: move, pointerdown: press, pointerleave: leave, pointercancel: leave }
  for (const [type, listener] of Object.entries(listeners)) handle.addEventListener(type, listener)
  return () => {
    clearTimeout(timer)
    for (const [type, listener] of Object.entries(listeners)) handle.removeEventListener(type, listener)
  }
}
