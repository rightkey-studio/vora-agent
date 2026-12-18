/** Shared product header tracking extracted from the Vora Assistant shell. */
import { useLayoutEffect } from 'react'
import './band.css'

/** @param {object} ref Mounted product container holding the title bar and tab row. */
export function useBand(ref) {
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    root.setAttribute('data-vora-product', '')
    const stop = trackBandTabs(root)
    return () => {
      stop()
      root.removeAttribute('data-vora-product')
    }
  }, [ref])
}

var BAND_CURRENT_TAB = '[aria-selected="true"],[aria-current="page"],[aria-checked="true"]'
function trackBandTabs(root) {
  var rows = new Set()
  var frame = 0
  var resize = new ResizeObserver(schedule)
  var mutation = new MutationObserver(schedule)
  function place(row) {
    var current = Array.prototype.find.call(row.children, function (tab) { return tab.matches(BAND_CURRENT_TAB) })
    if (current === undefined || row.offsetWidth === 0) {
      row.removeAttribute('data-vora-band-current')
      return
    }
    row.style.setProperty('--vora-band-track', row.scrollWidth + 'px')
    row.style.setProperty('--vora-band-thumb-x', current.offsetLeft + 'px')
    row.style.setProperty('--vora-band-thumb-w', current.offsetWidth + 'px')
    if (!row.hasAttribute('data-vora-band-current')) {
      row.setAttribute('data-vora-band-current', 'placed')
      requestAnimationFrame(function () { if (row.hasAttribute('data-vora-band-current')) row.setAttribute('data-vora-band-current', 'sliding') })
    }
  }
  function update() {
    frame = 0
    rows.forEach(function (row) {
      if (row.isConnected) return
      resize.unobserve(row)
      rows.delete(row)
    })
    root.querySelectorAll('[data-vora-band-tabs]').forEach(function (row) {
      if (!rows.has(row)) {
        rows.add(row)
        resize.observe(row)
      }
      place(row)
    })
  }
  function schedule() {
    if (frame === 0) frame = requestAnimationFrame(update)
  }
  // Watching the row's attributes as well would feed back on the custom properties written here.
  mutation.observe(root, { subtree: true, childList: true, attributeFilter: ['aria-selected', 'aria-current', 'aria-checked', 'hidden'] })
  update()
  return function () {
    cancelAnimationFrame(frame)
    resize.disconnect()
    mutation.disconnect()
  }
}
