/** What a file of this computer looks like, read by the browser before anything is sent. */
import { kindOf, typeOf } from './model/files.mjs'

const SMALL = 640
const PATIENCE = 3000
const unknown = { width: 0, height: 0, durationMs: 0 }

/** Settles with `unknown` for a file this browser cannot read; it can still be uploaded. */
function measure(file, tag, ready, read) {
  return new Promise(resolve => {
    const src = URL.createObjectURL(file)
    const element = document.createElement(tag)
    let timer = null
    const done = found => { clearTimeout(timer); element.removeAttribute('src'); URL.revokeObjectURL(src); resolve(found) }
    timer = setTimeout(done, PATIENCE, unknown)
    element.addEventListener(ready, () => done(read(element)), { once: true })
    element.addEventListener('error', () => done(unknown), { once: true })
    if (tag !== 'img') { element.preload = 'metadata'; element.muted = true }
    element.src = src
  })
}
/** @returns {Promise<{ width: number, height: number, durationMs: number }>} Zeros for what is not known. */
export function sizeOf(file) {
  const kind = kindOf(typeOf(file))
  if (kind !== 'video' && kind !== 'audio') return measure(file, 'img', 'load', image => ({ ...unknown, width: image.naturalWidth, height: image.naturalHeight }))
  return measure(file, kind, 'loadedmetadata', media => ({ width: media.videoWidth ?? 0, height: media.videoHeight ?? 0, durationMs: Number.isFinite(media.duration) ? Math.round(media.duration * 1000) : 0 }))
}

async function small(source, width, height) {
  const scale = Math.min(1, SMALL / Math.max(width, height))
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  return URL.createObjectURL(await canvas.convertToBlob({ type: 'image/webp', quality: .8 }))
}
function firstPicture(file) {
  return new Promise((resolve, reject) => {
    const src = URL.createObjectURL(file)
    const video = document.createElement('video')
    let timer = null
    const done = (settle, value) => { clearTimeout(timer); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(src); settle(value) }
    const fail = () => done(reject, new Error('unreadable'))
    timer = setTimeout(fail, PATIENCE)
    video.addEventListener('loadeddata', () => { small(video, video.videoWidth, video.videoHeight).then(url => done(resolve, url), fail) }, { once: true })
    video.addEventListener('error', fail, { once: true })
    video.muted = true
    video.preload = 'auto'
    video.src = src + '#t=0.1'
  })
}
/**
 * A small picture of the file. Whoever asked revokes it.
 * @returns {Promise<string | null>} Null for a sound and for what this browser cannot draw.
 */
export async function previewOf(file, { width, height }) {
  const kind = kindOf(typeOf(file))
  if (kind === 'audio') return null
  try {
    if (kind === 'video') return await firstPicture(file)
    // Scaled while it is decoded, so that a folder of large photographs is never held at full size.
    const bitmap = await createImageBitmap(file, width > SMALL || height > SMALL ? { [width >= height ? 'resizeWidth' : 'resizeHeight']: SMALL, resizeQuality: 'medium' } : {})
    try { return await small(bitmap, bitmap.width, bitmap.height) } finally { bitmap.close() }
  } catch { return null /* InvalidStateError: a damaged picture, or one of a kind this browser does not draw. */ }
}
