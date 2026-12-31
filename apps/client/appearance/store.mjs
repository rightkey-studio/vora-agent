/** Theme settings retain the Hub's revision and store only raster content in its managed directory. */
import { DEFAULT_APPEARANCE, UPLOAD_MAX_BYTES, UPLOAD_MAX_COUNT, UPLOAD_TYPES, resolveAppearance, selectWallpaper } from '../../../packages/theme/appearance.js'

const request = (method, payload = {}) => window.vora.request('appearance/' + method, payload)
const images = new Map()
const listeners = new Set()
let state = { config: DEFAULT_APPEARANCE, uploads: [], ready: false, error: false, busy: false }
let revision
let pending
let writing
let loading
function emit(patch) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

/** @returns {object} Current local preview and upload list. */
export const snapshot = () => state
/** @returns {Function} Release a presentation subscriber. */
export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

async function imageUrl(id) {
  if (!images.has(id)) {
    const read = request('read', { id }).then(({ base64, mime }) => {
      if (!Object.values(UPLOAD_TYPES).includes(mime)) throw Error('Unsupported image')
      const data = Uint8Array.fromBase64(base64)
      return URL.createObjectURL(new Blob([data], { type: mime }))
    }).catch(error => { images.delete(id); throw error })
    images.set(id, read)
  }
  return images.get(id)
}

function release(id) {
  const image = images.get(id)
  images.delete(id)
  if (image) void image.then(url => URL.revokeObjectURL(url), () => {})
}

async function readImages(uploads) {
  const items = []
  let broken = false
  for (const row of uploads.slice(0, UPLOAD_MAX_COUNT)) {
    try { items.push({ ...row, url: await imageUrl(row.id) }) }
    catch (error) { broken = true }
  }
  for (const id of images.keys()) if (!uploads.some(row => row.id === id)) release(id)
  return { items, broken }
}

async function uploadImage(file) {
  if (file.size < 1 || file.size > UPLOAD_MAX_BYTES || !Object.values(UPLOAD_TYPES).includes(file.type)) throw Error('Unsupported image')
  const bitmap = await createImageBitmap(file)
  bitmap.close()
  const bytes = new Uint8Array(await file.arrayBuffer())
  return request('upload', { base64: bytes.toBase64() })
}

/** @returns {Promise<void>} Reload the trusted selection and import any image from the earlier local cache once. */
export function loadAppearance(legacy = 0) {
  if (loading) return loading
  loading = (async () => {
    if (writing) await writing
    const { plugin, uploads } = await request('state')
    revision = plugin.revision
    const { items, broken } = await readImages(uploads)
    emit({ ready: true, enabled: plugin.enabled, config: resolveAppearance(plugin.config, items), uploads: items, error: broken })
    if (legacy && state.config.wallpaper === 'none' && localStorage.getItem('vora.wallpaper.imported') !== String(legacy)) {
      const cache = await caches.open('vora-wallpaper-v1')
      const old = await cache.match('/wallpaper')
      if (old && !await upload(await old.blob())) return
      localStorage.setItem('vora.wallpaper.imported', String(legacy))
    }
  })().catch(() => emit({ error: true })).finally(() => { loading = null })
  return loading
}

/** @returns {Promise<boolean>} Persist the latest preview after any preceding Hub save settles. */
export function change(patch) {
  const config = resolveAppearance({ ...state.config, ...patch }, state.uploads)
  emit({ config, error: false })
  pending = config
  if (!writing) {
    writing = (async () => {
      while (pending) {
        const next = pending
        pending = null
        const { plugin } = await request('configure', { revision, config: next })
        revision = plugin.revision
        if (!pending) emit({ config: resolveAppearance(plugin.config, state.uploads) })
      }
      return true
    })().catch(() => {
      pending = null
      emit({ error: true })
      return false
    }).finally(() => { writing = null })
  }
  return writing
}

/** @returns {Promise<boolean>} Choose a wallpaper together with the opacity that suits its kind. */
export const choose = wallpaper => change(selectWallpaper(state.config, wallpaper))

/** @returns {Promise<boolean>} Select a verified upload, reusing existing content-addressed files. */
export async function upload(file) {
  emit({ busy: true })
  try {
    const row = await uploadImage(file)
    if (!state.uploads.some(item => item.id === row.id)) {
      const url = await imageUrl(row.id)
      emit({ uploads: [...state.uploads, { ...row, url }] })
    }
    return await choose('custom:' + row.id)
  } catch (error) {
    emit({ error: true })
    return false
  } finally { emit({ busy: false }) }
}

/** @returns {Promise<void>} Clear the selected wallpaper before removing its owned file. */
export async function remove(id) {
  emit({ busy: true })
  try {
    if (!await choose('none')) return
    const result = await request('remove', { id })
    if (!result.removed) throw Error('Missing wallpaper')
    release(id)
    emit({ uploads: state.uploads.filter(row => row.id !== id) })
  } catch (error) { emit({ error: true }) }
  finally { emit({ busy: false }) }
}
