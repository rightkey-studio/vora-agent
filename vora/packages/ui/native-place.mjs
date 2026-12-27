/** Where a page the window draws by itself has to stand: over an element of ours, and out of the way of what opens above it. */
import { useLayoutEffect } from 'react'

const ABOVE = '[role=dialog], [role=alertdialog], [role=menu], [role=listbox]'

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
      const rect = covered ? null : bounds(element), key = JSON.stringify(rect)
      if (previous === key) return
      previous = key
      place(rect).catch(() => { if (live && previous === key) failed?.() })
    }
    const resize = new ResizeObserver(follow)
    resize.observe(element)
    const overlays = new MutationObserver(follow)
    overlays.observe(document.body, { childList: true, subtree: true })
    follow()
    return () => {
      live = false
      resize.disconnect()
      overlays.disconnect()
      void place(null).catch(() => { /* A page that is gone stands nowhere. */ })
    }
  }, [id])
}
