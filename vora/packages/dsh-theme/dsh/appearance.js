// Shared by Host and Client. The Hub saves these keys into the `theme` section of the plugin config through the
// schema in package.json; both sides read them only through `resolveAppearance`, so a stale or hand-edited value
// falls back per field instead of breaking the page.
export const CONFIG_SECTION = 'theme'
export const ROUTE = '/dsh-theme'
// The Host renders the saved appearance into the page, so the Client paints the wallpaper on its first frame instead
// of flashing the solid shell until `/state` answers.
export const APPEARANCE_GLOBAL = '__VORA_APPEARANCE__'
export const DEFAULT_APPEARANCE = Object.freeze({ wallpaper: 'none', wallpaperVisibility: 40, wallpaperBlur: 8 })
export const LIMITS = Object.freeze({ wallpaperVisibility: { min: 0, max: 100 }, wallpaperBlur: { min: 0, max: 40 } })
export const UPLOAD_ID = /^[0-9a-f]{32}$/
export const UPLOAD_TYPES = Object.freeze({ png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' })
export const UPLOAD_MAX_BYTES = 20 * 1024 * 1024
export const UPLOAD_MAX_COUNT = 24

// The wallpapers shipped with the theme (assets/wallpapers): the Vora Agent mascot's key art. Each has a full image and
// a 360px thumbnail for the gallery; the cut-out keeps its transparency, so the shell colour shows around the figure.
export const PRESETS = Object.freeze([
  { id: 'cutout', label: '透明立绘' },
  { id: 'coffee', label: '咖啡' },
  { id: 'blazer-white', label: '白西装' },
  { id: 'shirt', label: '白衬衫' },
  { id: 'turtleneck', label: '黑高领' },
  { id: 'blazer-black', label: '黑西装' },
  { id: 'street', label: '街角' },
  { id: 'window', label: '橱窗' },
  { id: 'tower', label: '玻璃楼' },
].map(Object.freeze))

export const uploadUrl = upload => `${ROUTE}/wallpapers/${upload.id}.${upload.ext}`
export const presetUrl = (preset, size = 'full') => `${ROUTE}/presets/${preset.id}${size === 'thumb' ? '.thumb' : ''}.webp`
export const findPreset = id => PRESETS.find(preset => preset.id === id) ?? null

const integer = (value, { min, max }, fallback) => Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback

// `uploads` is the Host's current list; a selection whose file is gone resolves to no wallpaper.
export function resolveAppearance(config, uploads) {
  const section = config && typeof config === 'object' && !Array.isArray(config) ? config : {}
  const selection = typeof section.wallpaper === 'string' ? section.wallpaper : DEFAULT_APPEARANCE.wallpaper
  return {
    wallpaper: wallpaperSelection(selection, uploads) ? selection : 'none',
    wallpaperVisibility: integer(section.wallpaperVisibility, LIMITS.wallpaperVisibility, DEFAULT_APPEARANCE.wallpaperVisibility),
    wallpaperBlur: integer(section.wallpaperBlur, LIMITS.wallpaperBlur, DEFAULT_APPEARANCE.wallpaperBlur),
  }
}

// The image URL a selection points at, or null for `none` and anything that does not exist.
export function wallpaperSelection(selection, uploads) {
  const [kind, id] = selection.split(':')
  if (kind === 'preset') { const preset = findPreset(id); return preset ? presetUrl(preset) : null }
  if (kind !== 'custom') return null
  return uploads.find(row => row.id === id)?.url ?? null
}
