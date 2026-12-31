// Shared by Host and Client. The Hub saves these keys into the `theme` section of the plugin config through the
// schema in package.json; both sides read them only through `resolveAppearance`, so a stale or hand-edited value
// falls back per field instead of breaking the page.
export const CONFIG_SECTION = 'theme'
export const ROUTE = '/dsh-theme'
// The Host renders the saved appearance into the page, so the Client paints the wallpaper on its first frame instead
// of flashing the solid shell until `/state` answers.
export const APPEARANCE_GLOBAL = '__VORA_APPEARANCE__'
export const DEFAULT_APPEARANCE = Object.freeze({ wallpaper: 'none', wallpaperVisibility: 40, wallpaperBlur: 8, wallpaperHue: 340, wallpaperSaturation: 50 })
export const LIMITS = Object.freeze({ wallpaperVisibility: { min: 0, max: 100 }, wallpaperBlur: { min: 0, max: 40 }, wallpaperHue: { min: 0, max: 360 }, wallpaperSaturation: { min: 0, max: 100 } })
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

// Low-saturation backdrops drawn in CSS: hue, then the OKLCH chroma in the dark and in the light theme.
export const COLORS = Object.freeze([
  { id: 'mist', label: '雾蓝', hue: 255, dark: .032, light: .024 },
  { id: 'pine', label: '松绿', hue: 170, dark: .024, light: .022 },
  { id: 'dusk', label: '暮紫', hue: 300, dark: .03, light: .022 },
  { id: 'clay', label: '陶土', hue: 40, dark: .026, light: .022 },
  { id: 'moss', label: '苔绿', hue: 118, dark: .024, light: .026 },
  { id: 'stone', label: '暖灰', hue: 70, dark: .007, light: .008 },
].map(Object.freeze))

// The user's own backdrop. Lightness stays with the theme, so text keeps its contrast at any hue and saturation.
export const CUSTOM_COLOR = 'color:custom'
export const customColor = ({ wallpaperHue: hue, wallpaperSaturation: saturation }) => ({ hue, dark: .064 * saturation / 100, light: .052 * saturation / 100 })

// The backdrop a selection stands for, or null for pictures, `none` and unknown names.
export const findColor = (selection, config = DEFAULT_APPEARANCE) => selection === CUSTOM_COLOR
  ? customColor(config) : COLORS.find(color => 'color:' + color.id === selection) ?? null

// What each slider of the custom backdrop runs through, drawn on its track.
export const HUE_TRACK = 'linear-gradient(to right in oklch longer hue, oklch(.7 .11 0), oklch(.7 .11 360))'
export const saturationTrack = hue => `linear-gradient(to right, oklch(.7 0 ${hue}), oklch(.7 .13 ${hue}))`

// One tone of a backdrop in both themes; the page's color-scheme picks the side.
const tone = ({ hue, dark, light }, [darkL, darkC], [lightL, lightC], turn = 0) =>
  `light-dark(oklch(${lightL} ${+(light * lightC).toFixed(4)} ${hue + turn}), oklch(${darkL} ${+(dark * darkC).toFixed(4)} ${hue + turn}))`

// The CSS image of a backdrop: soft light from above the figure on the new conversation page, falling off towards the bottom.
export const colorFill = color => [
  `radial-gradient(90% 80% at 62% 8%, ${tone(color, [.42, 1.25], [.96, .7])}, transparent)`,
  `radial-gradient(70% 70% at 0% 100%, ${tone(color, [.34, 1.1], [.88, 1.1], 14)}, transparent)`,
  `linear-gradient(${tone(color, [.31, 1], [.91, 1])}, ${tone(color, [.25, 1], [.87, 1])})`,
].join(', ')

// A backdrop is calm enough to show through more than a picture.
export const defaultVisibility = selection => findColor(selection) ? 70 : DEFAULT_APPEARANCE.wallpaperVisibility

// The settings that go with choosing a wallpaper: an opacity the user never touched follows the new kind's default.
export const selectWallpaper = (config, wallpaper) => ({
  wallpaper,
  ...(config.wallpaperVisibility === defaultVisibility(config.wallpaper) && { wallpaperVisibility: defaultVisibility(wallpaper) }),
})

export const uploadUrl = upload => `${ROUTE}/wallpapers/${upload.id}.${upload.ext}`
export const presetUrl = (preset, size = 'full') => `${ROUTE}/presets/${preset.id}${size === 'thumb' ? '.thumb' : ''}.webp`
export const findPreset = id => PRESETS.find(preset => preset.id === id) ?? null

const integer = (value, { min, max }, fallback) => Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback

// `uploads` is the Host's current list; a selection whose file is gone resolves to no wallpaper.
export function resolveAppearance(config, uploads) {
  const section = config && typeof config === 'object' && !Array.isArray(config) ? config : {}
  const selection = typeof section.wallpaper === 'string' ? section.wallpaper : DEFAULT_APPEARANCE.wallpaper
  return {
    wallpaper: findColor(selection) || wallpaperSelection(selection, uploads) ? selection : 'none',
    wallpaperVisibility: integer(section.wallpaperVisibility, LIMITS.wallpaperVisibility, defaultVisibility(selection)),
    wallpaperBlur: integer(section.wallpaperBlur, LIMITS.wallpaperBlur, DEFAULT_APPEARANCE.wallpaperBlur),
    wallpaperHue: integer(section.wallpaperHue, LIMITS.wallpaperHue, DEFAULT_APPEARANCE.wallpaperHue),
    wallpaperSaturation: integer(section.wallpaperSaturation, LIMITS.wallpaperSaturation, DEFAULT_APPEARANCE.wallpaperSaturation),
  }
}

// The image URL a selection points at, or null for `none`, a backdrop and anything that does not exist.
export function wallpaperSelection(selection, uploads) {
  const [kind, id] = selection.split(':')
  if (kind === 'preset') { const preset = findPreset(id); return preset ? presetUrl(preset) : null }
  if (kind !== 'custom') return null
  return uploads.find(row => row.id === id)?.url ?? null
}
