/** Where a page the window draws by itself has to stand: over an element of ours, and out of the way of what opens above it. */
import { useLayoutEffect } from 'react'

const ABOVE = '[role=dialog], [role=alertdialog], [role=menu], [role=listbox]'
/** What floats covers the page only where it stands, and says so again in this attribute when it moves. */
const FLOATS = 'data-floats'

function bounds(element) {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x: Math.round(x), y: Math.round(y), width: Math.floor(width), height: Math.floor(height) }
}

/**
 * @param {{ current: HTMLElement | null }} ref The element the page stands over.
 * @param {string | null} id The page that stands there now, or null while there is none.
 * @param {(bounds: object | null) => Promise<unknown>} place Puts the page there each time its place changes, and takes it
 *   away with `null` while something covers it and once it is done with.
 * @param {() => void} [failed] Told when the page could not be put where it now belongs.
 */
export function useNativePlace(ref, id, place, failed) {
  useLayoutEffect(() => {
    if (!id) return
    const element = ref.current
    let previous
    let live = true
    function follow() {
      const covered = [...document.querySelectorAll(ABOVE)].some(node => !node.contains(element) && node.getClientRects().length)
      const own = element.getBoundingClientRect()
      const crossed = [...document.querySelectorAll('[' + FLOATS + ']')].some(node => {
        const box = node.getBoundingClientRect()
        return box.left < own.right && box.right > own.left && box.top < own.bottom && box.bottom > own.top
      })
      const rect = covered || crossed ? null : bounds(element), key = JSON.stringify(rect)
      if (previous === key) return
      previous = key
      place(rect).catch(() => { if (live && previous === key) failed?.() })
    }
    const resize = new ResizeObserver(follow)
    resize.observe(element)
    const overlays = new MutationObserver(follow)
    overlays.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: [FLOATS] })
    follow()
    return () => {
      live = false
      resize.disconnect()
      overlays.disconnect()
      void place(null).catch(() => { /* A page that is gone stands nowhere. */ })
    }
  }, [id])
}
