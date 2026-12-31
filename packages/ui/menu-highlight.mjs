// The gliding hover highlight of a menu panel. Modified from Cindy's
// dropdown-menu-highlight (Apache-2.0, Copyright 2026 XD Inc.; see NOTICE):
// its rules are kept and the code is trimmed to what these panels use.
//
// One highlight layer per panel glides between rows with `transform` instead
// of every row fading its own background. It is purely visual: the list
// primitive keeps focus, roles and keys.
// - Anywhere inside the panel the row nearest the pointer wins, so the gaps
//   between rows, the padding and the strips around separators never flicker.
// - Each time the pointer enters, the layer fades in on the target row and
//   then glides; leaving fades it out. Keyboard input follows the primitive's
//   `data-highlighted` row.
// - A row whose menu is open keeps the layer while the pointer is elsewhere, so the
//   row needs no ground of its own. A modal menu takes the pointer from the panel
//   without it having moved: until the panel gets it back it is followed on the
//   document, and the row under it still has the layer when the menu closes.
// - Only transform and opacity animate; size snaps. Reduced motion drops the slide.
// - Rows marked `data-menu-row` take part; `data-disabled` rows never get it.
//   The row under the layer carries `data-menu-active`, so its weight follows it.
// - Pointer, key, focus and scroll input is coalesced into one update per frame.

export const MENU_ROW = 'data-menu-row'
const ACTIVE = 'data-menu-active'
const MOVE = 'transform var(--vora-motion-highlight), opacity var(--vora-motion-highlight)'
const FADE_IN = 'opacity var(--vora-motion-highlight)'
const FADE_OUT = 'opacity var(--vora-duration-feedback) ease-in'

/**
 * @param {HTMLElement} panel - the scrolling panel; `layer` is its direct child.
 * @param {HTMLElement} layer
 * @param {{ keyboardSource?: EventTarget }} [options] - where keys are pressed when focus stays outside the panel (the composer's field).
 * @returns {() => void} detaches the highlight.
 */
export function attachMenuHighlight(panel, layer, { keyboardSource } = {}) {
  const view = panel.ownerDocument.defaultView
  let pointer = null
  let input = 'keyboard'
  let away = null
  let active = null
  const reduced = () => panel.ownerDocument.documentElement.dataset.motion === 'reduced' || typeof view.matchMedia === 'function' && view.matchMedia('(prefers-reduced-motion: reduce)').matches
  let rowCache = null
  const rows = () => (rowCache ??= [...panel.querySelectorAll(`[${MENU_ROW}]`)])
  const isOpen = row => row.dataset.state === 'open'
  const eligible = row => Boolean(row?.isConnected && !row.hasAttribute('data-disabled'))

  // Client rects include an open animation's scale; the layer lives in layout pixels.
  const place = row => {
    const p = panel.getBoundingClientRect()
    const r = row.getBoundingClientRect()
    const sx = panel.offsetWidth > 0 && p.width > 0 ? p.width / panel.offsetWidth : 1
    const sy = panel.offsetHeight > 0 && p.height > 0 ? p.height / panel.offsetHeight : 1
    layer.style.width = `${r.width / sx}px`
    layer.style.height = `${r.height / sy}px`
    layer.style.transform = `translate(${(r.left - p.left) / sx - panel.clientLeft + panel.scrollLeft}px, ${(r.top - p.top) / sy - panel.clientTop + panel.scrollTop}px)`
  }

  const show = target => {
    if (target === active) return
    active?.removeAttribute(ACTIVE)
    target?.setAttribute(ACTIVE, '')
    if (!target) {
      layer.style.transition = FADE_OUT
      layer.style.opacity = '0'
      active = null
      return
    }
    if (!active) {
      // Entering: start on the target, invisible, then fade in there.
      layer.style.transition = 'none'
      place(target)
      layer.style.opacity = '0'
      void layer.offsetWidth
    }
    layer.style.transition = reduced() ? FADE_IN : MOVE
    place(target)
    layer.style.opacity = '1'
    active = target
  }

  const nearest = (x, y) => {
    const p = panel.getBoundingClientRect()
    if (x < p.left || x > p.right || y < p.top || y > p.bottom) return null
    let best = null
    let distance = Infinity
    for (const row of rows()) {
      const r = row.getBoundingClientRect()
      if (r.height <= 0) continue
      const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
      if (d < distance) {
        distance = d
        best = row
      }
    }
    return best
  }

  const update = () => {
    const target = input === 'pointer' && pointer ? nearest(pointer.x, pointer.y)
      : rows().find(row => row.hasAttribute('data-highlighted')) ?? rows().find(isOpen) ?? (away && nearest(away.x, away.y))
    show(eligible(target) ? target : null)
  }

  let frame = 0
  let replace = false
  const flush = () => {
    frame = 0
    if (replace && active) {
      layer.style.transition = 'none'
      place(active)
    }
    replace = false
    update()
  }
  const schedule = () => { if (!frame) frame = view.requestAnimationFrame(flush) }
  const onScroll = () => { replace = true; schedule() }
  const at = event => ({ x: event.clientX, y: event.clientY })
  const onMove = event => { input = 'pointer'; pointer = at(event); away = null; schedule() }
  const onLeave = event => { pointer = null; input = 'keyboard'; away = rows().some(isOpen) ? at(event) : null; update() }
  // While a modal menu is up the pointer reaches only the root and the menu itself.
  const onAway = event => {
    if (!away || panel.contains(event.target)) return
    away = event.target === panel.ownerDocument.documentElement || rows().some(isOpen) ? at(event) : null
    schedule()
  }
  const onKey = () => { input = 'keyboard'; schedule() }
  const observer = new view.MutationObserver(records => {
    if (records.some(record => record.type === 'childList')) rowCache = null
    if (input === 'keyboard' || !pointer || (active && !active.isConnected)) update()
  })
  observer.observe(panel, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-highlighted', 'data-disabled', 'data-state'] })
  panel.addEventListener('pointermove', onMove)
  panel.addEventListener('pointerleave', onLeave)
  panel.addEventListener('keydown', onKey, true)
  keyboardSource?.addEventListener('keydown', onKey, true)
  panel.ownerDocument.addEventListener('pointermove', onAway, true)
  panel.addEventListener('scroll', onScroll, true)
  schedule()
  return () => {
    active?.removeAttribute(ACTIVE)
    view.cancelAnimationFrame(frame)
    observer.disconnect()
    panel.removeEventListener('pointermove', onMove)
    panel.removeEventListener('pointerleave', onLeave)
    panel.removeEventListener('keydown', onKey, true)
    keyboardSource?.removeEventListener('keydown', onKey, true)
    panel.ownerDocument.removeEventListener('pointermove', onAway, true)
    panel.removeEventListener('scroll', onScroll, true)
  }
}
