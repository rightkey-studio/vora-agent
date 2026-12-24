// Pixels in one line, for mice that report lines instead of pixels.
const LINE = 32

/**
 * How far a wheel turned over a single row moves it sideways.
 * @param {WheelEvent} event
 * @param {{ scrollLeft: number, clientWidth: number, scrollWidth: number }} row
 * @returns {number} Pixels; 0 leaves the event to the browser: a sideways swipe, a zoom, a page already scrolling, or no way left to go.
 */
export function sideways({ deltaX, deltaY, deltaMode, ctrlKey, cancelable }, { scrollLeft, clientWidth, scrollWidth }) {
  if (ctrlKey || !cancelable || Math.abs(deltaX) >= Math.abs(deltaY)) return 0
  if (deltaY > 0 ? scrollLeft + clientWidth >= scrollWidth - 1 : scrollLeft <= 1) return 0
  return deltaY * [1, LINE, clientWidth][deltaMode]
}

/**
 * Lets a wheel turn a row sideways and names in `data-fade` the ends that hide more of it (`start`, `end`).
 * Attach again when the row's content changes.
 * @param {HTMLElement} node The scrolling row.
 * @returns {() => void} Detaches it.
 */
export function attachSideScroll(node) {
  const mark = () => { node.dataset.fade = [node.scrollLeft > 1 && 'start', node.scrollLeft + node.clientWidth < node.scrollWidth - 1 && 'end'].filter(Boolean).join(' ') }
  const turn = event => {
    const by = sideways(event, node)
    if (!by) return
    event.preventDefault()
    node.scrollLeft += by
  }
  mark()
  node.addEventListener('scroll', mark, { passive: true })
  // React listens to the wheel passively, which cannot keep the page still.
  node.addEventListener('wheel', turn, { passive: false })
  const watch = new ResizeObserver(mark)
  watch.observe(node)
  return () => { node.removeEventListener('scroll', mark); node.removeEventListener('wheel', turn); watch.disconnect() }
}
