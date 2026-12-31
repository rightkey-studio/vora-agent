/** What a wheel or a trackpad does to the board. */

/*
 * The board's wheel: a mouse wheel zooms and a trackpad's two
 * fingers pan by default, the way most canvases work; either can be switched in 设置「鼠标与触控板」, and
 * both have a speed. A pinch (a wheel event with ctrlKey, as Chrome, Edge and Firefox send it) always
 * zooms. Browsers do not say which device sent a wheel event, so it is told from the event itself:
 *
 * - lines or pages (deltaMode ≠ 0): a mouse wheel (Firefox);
 * - a sideways part: a trackpad;
 * - otherwise the legacy wheelDeltaY is compared with deltaY. On a Mac both devices send three times deltaY,
 *   and a trackpad moves by whole pixels where a wheel sends fractions (4.0002) or whole lines of 40.
 *   On Windows a trackpad sends the same amount and a wheel 120 a notch, which Linux has in both;
 * - without it, whole, large steps are a wheel and small or fractional ones a trackpad.
 *
 * Page zoom (⌘+ in the View menu) divides deltaY and cuts wheelDeltaY to a whole number, so 7 pixels at 120%
 * arrive as 5.83 and -17: the two are compared within one, and pixels counted with the zoom taken out.
 *
 * Events close together belong to one gesture and keep the first event's answer, so a trackpad's slow
 * tail is never taken for a wheel halfway through. One that began with exactly a line's worth is taken back
 * from the wheel by the first event only a trackpad sends.
 */
export const MIN_ZOOM = 0.1, MAX_ZOOM = 4
const GESTURE_MS = 140, LINE = 16, MAC_LINE = 40, NOTCH = 120

// Speed 1–10 as a factor: 5 is 1×, each 3 steps doubles or halves it.
export const speedScale = level => 2 ** ((Number(level) - 5) / 3)

const whole = value => Math.abs(value - Math.round(value)) < 1e-4

/** What only a trackpad sends: Windows' equal amounts, or a Mac's whole pixels that are no whole lines. Firefox tells lines only when deltaMode is read before deltaY. */
function onlyTrackpad(event, pageZoom) {
  if (event.deltaMode || !event.wheelDeltaY) return false
  const { deltaY, wheelDeltaY } = event, moved = deltaY * pageZoom
  const near = value => Math.abs(wheelDeltaY + value) < 1.001
  return (near(deltaY) && !whole(moved / NOTCH)) || (near(3 * deltaY) && whole(moved) && !whole(moved / MAC_LINE))
}

/** @param {number} pageZoom How far the page itself is zoomed, 1 for 100%. */
export function wheelDevice(event, last = null, pageZoom = 1) {
  if (event.ctrlKey) return 'pinch'
  if (last && last.device !== 'pinch' && event.timeStamp - last.at < GESTURE_MS) return last.device === 'mouse' && onlyTrackpad(event, pageZoom) ? 'trackpad' : last.device
  if (event.deltaMode && event.deltaMode !== 0) return 'mouse'
  if (event.deltaX) return 'trackpad'
  if (typeof event.wheelDeltaY === 'number' && event.wheelDeltaY) return onlyTrackpad(event, pageZoom) ? 'trackpad' : 'mouse'
  return Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 50 ? 'mouse' : 'trackpad'
}

const pixels = (delta, mode) => delta * (mode === 1 ? LINE : mode === 2 ? 400 : 1)

/*
 * The viewport after one wheel event: `view` {x, y, zoom}, `point` where the pointer is relative to the
 * board, `device` from wheelDevice, `pointer` the person's preferences (prefs.pointer).
 */
export function wheelView(event, view, point, device, pointer) {
  const dx = pixels(event.deltaX, event.deltaMode), dy = pixels(event.deltaY, event.deltaMode)
  const mode = device === 'pinch' ? 'zoom' : device === 'mouse' ? pointer.wheel : pointer.trackpad
  if (mode === 'zoom') {
    // A pinch's steps are small and many; a wheel's few and large.
    const rate = (device === 'pinch' ? 0.01 : 0.002) * speedScale(pointer.zoomSpeed)
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * Math.exp(-dy * rate)))
    const k = zoom / view.zoom
    return { x: point.x - (point.x - view.x) * k, y: point.y - (point.y - view.y) * k, zoom }
  }
  const rate = 0.5 * speedScale(pointer.panSpeed)
  // A mouse wheel with Shift scrolls sideways.
  const [px, py] = device === 'mouse' && event.shiftKey && !dx ? [dy, 0] : [dx, dy]
  return { x: view.x - px * rate, y: view.y - py * rate, zoom: view.zoom }
}

// Apply each delta with its own pointer anchor and zoom limits, but publish only
// the composed viewport. A pointer-down flushes before hit testing a new drag.
export function wheelFrames(read, apply, request = requestAnimationFrame, cancel = cancelAnimationFrame) {
  let frame = null, events = []
  function flush() {
    if (frame !== null) cancel(frame)
    frame = null
    if (!events.length) return
    const batch = events
    events = []
    const { view, bounds } = read()
    let next = view
    for (const { event, device, pointer } of batch) {
      next = wheelView(event, next, { x: event.clientX - bounds.left, y: event.clientY - bounds.top }, device, pointer)
    }
    if (next.x !== view.x || next.y !== view.y || next.zoom !== view.zoom) apply(next)
  }
  return {
    push(event, device, pointer) {
      events.push({ event, device, pointer })
      frame ??= request(() => { frame = null; flush() })
    },
    flush,
  }
}

// onMoveEnd is also emitted after each programmatic wheel step. Keep the live
// viewport for saves, but touch synchronous browser storage once per gesture.
export function viewWriter(write, delay = GESTURE_MS) {
  let timer, pending
  function flush() {
    clearTimeout(timer)
    if (pending) write(pending)
    pending = null
  }
  return {
    remember(view) {
      pending = view
      clearTimeout(timer)
      timer = setTimeout(flush, delay)
    },
    flush,
  }
}
