/** One sound at a time in a window, whichever player it comes from. */
let heard = null

/** @param {HTMLMediaElement} element Begins to be heard: what was heard before it is paused where it is. */
export function sole(element) {
  const before = heard
  heard = element
  if (before !== element) before?.pause()
}
