/** Wallpaper storage accepts opaque digests and raster content only. */
const UPLOAD_ID = /^[0-9a-f]{32}$/u
const UPLOAD_MAX_BYTES = 20 * 1024 * 1024
const LIMITS = { wallpaperBlur: { min: 0, max: 40 }, wallpaperVisibility: { min: 0, max: 100 } }

const exact = (value, keys) => !!value && Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
const digest = value => typeof value === 'string' && UPLOAD_ID.test(value)
const item = value => exact(value, ['id']) && digest(value.id)
const range = (value, limit) => Number.isInteger(value) && value >= limit.min && value <= limit.max
function wallpaper(value) {
  return typeof value === 'string' && (value === 'none' ||
    (value.startsWith('custom:') && digest(value.slice(7))) ||
    (/^preset:[a-z-]{1,24}$/u.test(value)))
}
export const appearanceOperations = {
  'appearance/state': value => exact(value, []),
  'appearance/read': item,
  'appearance/remove': item,
  'appearance/upload': value => exact(value, ['base64']) && typeof value.base64 === 'string' &&
    value.base64.length > 0 && value.base64.length <= Math.ceil(UPLOAD_MAX_BYTES / 3) * 4 &&
    value.base64.length % 4 === 0 && /^[a-zA-Z0-9+/]+={0,2}$/u.test(value.base64),
  'appearance/configure': value => exact(value, ['revision', 'config']) &&
    typeof value.revision === 'string' && value.revision.length > 0 && value.revision.length <= 256 &&
    exact(value.config, ['wallpaper', 'wallpaperBlur', 'wallpaperVisibility']) &&
    wallpaper(value.config.wallpaper) && range(value.config.wallpaperBlur, LIMITS.wallpaperBlur) &&
    range(value.config.wallpaperVisibility, LIMITS.wallpaperVisibility),
}
const ref = { id: 'a'.repeat(32) }
export const appearanceExamples = {
  'appearance/state': {}, 'appearance/read': ref, 'appearance/remove': ref,
  'appearance/upload': { base64: 'iVBORw0KGgo=' },
  'appearance/configure': { revision: 'r1', config: { wallpaper: 'preset:coffee', wallpaperBlur: 8, wallpaperVisibility: 40 } },
}
