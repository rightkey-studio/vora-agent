/** First frames of videos, decoded once per file and board. */

// The fragment asks for a moment just past the start: some videos paint nothing at 0.
export const firstFrame = url => `${url}#t=0.001`

// Decoding happens once per asset on this board, independent of expiring URL signatures.
// Keep no global list of files, and discard the frame with its last consumer.
const boards = new WeakMap()
export const videoFrameKey = asset => asset?.id ? `${asset.kind}:${asset.id}` : ''

export function boardFrames(board) {
  if (!boards.has(board)) boards.set(board, createFramePool())
  return boards.get(board)
}

export function createFramePool(decode = decodeFrame, limit = 4) {
  const entries = new Map(), waiting = new Set()
  let active = 0
  function pump() {
    while (active < limit && waiting.size) {
      const entry = waiting.values().next().value
      waiting.delete(entry)
      active++
      const { src, controller } = entry
      delete entry.src
      decode(src, controller.signal).then(entry.resolve, () => entry.resolve(null)).finally(() => {
        active--
        pump()
      })
    }
  }
  return {
    acquire(key, src) {
      let entry = entries.get(key)
      if (!entry) {
        entry = { src, users: 0, controller: new AbortController() }
        entry.frame = new Promise(resolve => { entry.resolve = resolve })
        entries.set(key, entry)
        waiting.add(entry)
        pump()
      }
      entry.users++
      let released = false
      return {
        frame: entry.frame,
        release() {
          if (released) return
          released = true
          if (--entry.users) return
          entries.delete(key)
          if (waiting.delete(entry)) entry.resolve(null)
          entry.controller.abort()
        },
      }
    },
  }
}

// Share one lossless image where storage permits it. When a signed URL
// can only be displayed, use the original canvas as a draw-only source.
async function decodeFrame(src, signal) {
  const frame = await capture(src, signal)
  if (!frame || signal.aborted) return null
  const { image, duration } = frame
  if (frame.drawOnly) return frame
  try {
    const blob = await new Promise(resolve => image.toBlob(resolve))
    if (!blob || signal.aborted) return frame
    const url = URL.createObjectURL(blob)
    signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
    return { url, width: image.width, height: image.height, duration }
  } catch {
    // A same-origin URL may have redirected to storage.
    return frame
  }
}

function capture(src, signal) {
  return new Promise(resolve => {
    const video = document.createElement('video')
    const cancel = () => finish(null)
    const timer = setTimeout(cancel, 15000)
    function finish(result) {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      video.onloadeddata = video.onseeked = video.onerror = null
      video.removeAttribute('src')
      video.load()
      resolve(result)
    }
    signal.addEventListener('abort', cancel)
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    const crossOrigin = new URL(src, location.href).origin !== location.origin
    if (crossOrigin) video.crossOrigin = 'anonymous'
    video.onerror = () => {
      if (!video.crossOrigin) { cancel(); return }
      video.removeAttribute('crossorigin')
      video.load()
    }
    video.onloadeddata = video.onseeked = () => {
      if (video.seeking || video.readyState < 2) return
      try {
        const image = document.createElement('canvas')
        if (!video.videoWidth || !video.videoHeight) { cancel(); return }
        image.width = video.videoWidth
        image.height = video.videoHeight
        image.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0)
        finish({ image, duration: video.duration, drawOnly: crossOrigin && !video.crossOrigin })
      } catch { cancel() }
    }
    video.src = firstFrame(src)
  })
}
