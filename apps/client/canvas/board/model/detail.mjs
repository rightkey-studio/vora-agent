/** Which copy of a picture the board shows, one viewport subscription for all of them. */

// A picture node shows the smallest scaled copy that still looks sharp at its size on screen (level of
// detail): the 512px thumbnail, then 1024 and 2048 (WebP copies storage signs), and the
// original only once the node is wider on screen than the largest copy. A canvas of 4K PNGs zoomed in
// used to load every original at once (69 pictures, ~350MB, ~1.8GB of decoded pixels).
// `screenWidth` is the picture's width in device pixels, `naturalWidth` its own; the answer is the width
// to sign, 0 for the original. Between two steps it keeps `current`, so a zoom resting near an edge does not flip.
// A picture past MAX_SHOWN_PIXELS is never
// loaded whole to be looked at, whatever the zoom: its 4096 copy is the most shown, the original is for
// download. A 6120×10880 PNG is 90MB to fetch and 254MB decoded; zoomed in it took the tab past 2.2GB.
// `naturalHeight` (0: unknown) is what tells such a picture apart.
export const THUMBNAIL_WIDTH = 512
export const DETAIL_WIDTHS = [THUMBNAIL_WIDTH, 1024, 2048, 4096]
export const MAX_SHOWN_PIXELS = 40_000_000
export function pictureDetail(screenWidth, naturalWidth, current = THUMBNAIL_WIDTH, naturalHeight = 0) {
  const whole = !(naturalHeight > 0 && naturalWidth * naturalHeight > MAX_SHOWN_PIXELS)
  const ladder = [...DETAIL_WIDTHS.filter(width => width < naturalWidth), ...(whole ? [0] : [])]
  const pixels = step => ladder[step] || naturalWidth
  let step = Math.max(0, ladder.indexOf(current))
  while (step < ladder.length - 1 && screenWidth > pixels(step) * 1.1) step++
  while (step > 0 && screenWidth < pixels(step - 1) * 0.8) step--
  return ladder[step]
}
// The width to sign for a picture shown whole (object-fit: contain) in a frame of `frameWidth`×`frameHeight`
// CSS pixels: the viewer's stage and the cull view. The smallest copy at least as wide as the
// picture is on screen, in device pixels, so a picture sized by its own pixels still fills the frame; past
// the largest copy, the original, or that copy for a picture past MAX_SHOWN_PIXELS. 0 (the original) when
// its size is unknown.
export function fittedDetail(frameWidth, frameHeight, naturalWidth, naturalHeight, ratio = globalThis.devicePixelRatio || 1) {
  if (!(naturalWidth > 0 && naturalHeight > 0 && frameWidth > 0 && frameHeight > 0)) return 0
  const shown = Math.min(frameWidth, frameHeight * naturalWidth / naturalHeight, naturalWidth) * ratio
  const ladder = DETAIL_WIDTHS.filter(width => width < naturalWidth)
  const fit = ladder.find(width => width >= shown)
  if (fit) return fit
  return naturalWidth * naturalHeight > MAX_SHOWN_PIXELS ? ladder.at(-1) || 0 : 0
}

// A thumbnail stands in only for a still picture known to be wider than it: a GIF plays as the original,
// and a picture of unknown size loads the original so its real size can be read.
export const hasThumbnail = data => !data?.gif && data?.asset?.content_type !== 'image/gif' && (data?.asset?.kind === 'upload' || data?.asset?.kind === 'generation') && data?.width > THUMBNAIL_WIDTH
// One viewport subscription per React Flow store. Re-evaluate visible pictures
// only after motion settles, then bound concurrent signing, fetching and decoding.
const queues = new WeakMap()

export function detailQueue(store) {
  // useStoreApi returns a new wrapper per component, with shared store functions.
  if (!queues.has(store.subscribe)) queues.set(store.subscribe, createDetailQueue(store))
  return queues.get(store.subscribe)
}

export function createDetailQueue(store, { limit = 4, settle = 90 } = {}) {
  const watchers = new Set(), waiting = new Set()
  let unsubscribe, timer, running = 0
  function pump() {
    while (!timer && running < limit && waiting.size) {
      const job = waiting.values().next().value
      waiting.delete(job)
      job.active = true
      running++
      job.start(job.finish)
    }
  }
  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const zoom = store.getState().transform[2]
      for (const update of watchers) update(zoom)
      timer = null
      pump()
    }, settle)
  }
  return {
    watch(update) {
      watchers.add(update)
      unsubscribe ??= store.subscribe((state, before) => {
        if (state.transform !== before.transform) schedule()
      })
      schedule()
      return () => {
        watchers.delete(update)
        if (!watchers.size) {
          unsubscribe()
          unsubscribe = null
          clearTimeout(timer)
          timer = null
        }
      }
    },
    enqueue(start) {
      const job = { start, active: false, finish() {
        waiting.delete(job)
        if (!job.active) return
        job.active = false
        running--
        pump()
      } }
      waiting.add(job)
      pump()
      return job.finish
    },
  }
}

// Loading a stale layer must neither displace the current one nor release
// another picture's slot. Each request owns its completion callback.
export function watchPicture(queue, choose, show, load, initial = null) {
  let stop, cancel, release, shown = initial, aim
  const drop = () => {
    shown = null
    show(null)
  }
  function reset() {
    if (cancel) {
      cancel()
      cancel = null
      load(null)
    }
  }
  function update(zoom) {
    const width = choose(zoom, aim ?? shown)
    if (width === aim) return
    reset()
    aim = width
    if (width === null) { drop(); return }
    if (width === shown) return
    let live = true, timeout
    const finish = queue.enqueue(done => {
      const complete = success => {
        if (!live) return
        live = false
        clearTimeout(timeout)
        done()
        cancel = null
        if (success) { shown = width; show(width) }
        else aim = undefined
        load(null)
      }
      // A stalled image must not occupy a decode slot indefinitely.
      timeout = setTimeout(() => complete(false), 30_000)
      load({ width, loaded: () => complete(true), lost: missing => { if (missing) complete(false) } })
    })
    cancel = () => { live = false; clearTimeout(timeout); finish() }
  }
  return {
    visibility(visible) {
      clearTimeout(release)
      if (visible) {
        stop ??= queue.watch(update)
      } else {
        stop?.()
        stop = null
        reset()
        aim = undefined
        if (shown !== null) release = setTimeout(drop, 300)
      }
    },
    dispose() {
      stop?.()
      cancel?.()
      clearTimeout(release)
    },
  }
}
