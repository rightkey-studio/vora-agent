// DESIGN.md §5.6: one scrollbar for the whole window, shown only while its area scrolls. The official shell draws every
// scrollbar from the `--dsh-scrollbar-*` custom properties (width, thumb border, track margin, thumb colour); the theme
// sets them on every element, above the per-component values the official code and plugins declare, so no area keeps a
// scrollbar of its own. The 10px bar with a 3px transparent border paints a 4px pill clear of both edges; the track
// stops one card radius short of each end, so the pill never runs into a rounded corner (16px is the largest radius a
// scrolling area has). An area that hides its scrollbar (`scrollbar-width: none`) keeps hiding it.

const thumb = percent => `color-mix(in srgb, var(--vora-ink, var(--dsw-alias-label-primary)) ${percent}%, transparent)`

export const SCROLLING_ATTRIBUTE = 'data-vora-scrolling'
// How long the bar stays after the last scroll event of its area.
export const SCROLLBAR_LINGER_MS = 900

export const SCROLLBAR_CSS = [
  `:root body *{--dsh-scrollbar-width:10px;--dsh-scrollbar-thumb-border:3px;--dsh-scrollbar-track-margin:var(--vora-radius-card,16px);--dsh-scrollbar-thumb:transparent;--dsh-scrollbar-thumb-hover:${thumb(30)}}`,
  `:root body [${SCROLLING_ATTRIBUTE}]{--dsh-scrollbar-thumb:${thumb(16)}}`,
  ':root body ::-webkit-scrollbar-thumb{background-color:var(--dsh-scrollbar-thumb)}',
  // Under the pointer the bar shows whether or not the area is scrolling, so it can be found and dragged.
  ':root body ::-webkit-scrollbar-thumb:is(:hover,:active){background-color:var(--dsh-scrollbar-thumb-hover)}',
  // The official track margin is a block margin, right for a vertical bar only; a horizontal bar clears the corners
  // at its two ends instead.
  ':root body ::-webkit-scrollbar-track:horizontal{margin-block:0;margin-inline:var(--dsh-scrollbar-track-margin)}',
].join('\n')

// Marks the element that scrolled until it rests. Scroll events do not bubble, so one capturing listener on the
// document sees every scrolling area, the page's own included.
export function trackScrolling(doc = document) {
  const timers = new Map()
  function settle(element) {
    timers.delete(element)
    element.removeAttribute(SCROLLING_ATTRIBUTE)
  }
  function onScroll(event) {
    const element = event.target === doc ? doc.scrollingElement : event.target
    if (!(element instanceof Element)) return
    clearTimeout(timers.get(element))
    if (!element.hasAttribute(SCROLLING_ATTRIBUTE)) element.setAttribute(SCROLLING_ATTRIBUTE, '')
    timers.set(element, setTimeout(settle, SCROLLBAR_LINGER_MS, element))
  }
  doc.addEventListener('scroll', onScroll, { capture: true, passive: true })
  return () => {
    doc.removeEventListener('scroll', onScroll, { capture: true })
    timers.forEach((timer, element) => {
      clearTimeout(timer)
      element.removeAttribute(SCROLLING_ATTRIBUTE)
    })
    timers.clear()
  }
}
