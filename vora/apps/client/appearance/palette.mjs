/** Per-mode overrides stored in the desktop browser partition, independent of wallpaper settings. */
export const defaults = {
  light: { background: '#FFFFFF', foreground: '#111111', accent: '#111111' },
  dark: { background: '#0A0A0A', foreground: '#EEEEEE', accent: '#EEEEEE' },
}

/** @returns {string | undefined} A six-digit RGB color safe for a CSS variable. */
export function hex(value) {
  if (typeof value !== 'string') return
  const digits = /^#?([0-9a-f]{6})$/i.exec(value.trim())?.[1]
  if (digits) return '#' + digits.toUpperCase()
}

/** @returns {object} Only explicit, valid choices survive a preference reload. */
export function readPalettes(value) {
  const result = { dark: {}, light: {} }
  for (const mode of Object.keys(result)) {
    for (const role of Object.keys(defaults[mode])) {
      const color = hex(value?.[mode]?.[role])
      if (color && color !== defaults[mode][role]) result[mode][role] = color
    }
  }
  return result
}

function luminance(color) {
  const [r, g, b] = color.slice(1).match(/../g).map(pair => {
    const value = parseInt(pair, 16) / 255
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  })
  return .2126 * r + .7152 * g + .0722 * b
}

/** @returns {number} Relative luminance contrast of two sRGB colors. */
export function contrast(first, second) {
  const a = luminance(first), b = luminance(second)
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
}

/** Apply only custom values. Removing the inline property restores the active CSS theme. */
export function applyPalette(root, colors) {
  const { background, foreground, accent } = colors
  root.toggleAttribute('data-custom-background', !!background)
  root.toggleAttribute('data-custom-text', !!(foreground || background))
  root.toggleAttribute('data-custom-accent', !!accent)
  const onAccent = accent && (contrast(accent, '#FFFFFF') > contrast(accent, '#000000') ? '#fff' : '#000')
  const hover = accent && (onAccent === '#000' ? '#fff' : '#000')
  const properties = { canvas: background, ink: foreground, primary: accent, 'on-primary': onAccent, 'hover-target': hover }
  for (const [name, value] of Object.entries(properties)) {
    if (value) root.style.setProperty('--vora-' + name, value)
    else root.style.removeProperty('--vora-' + name)
  }
}

/** What the user says to partners, first the default. White words stand at least 4.5:1 on each. */
export const BUBBLES = ['#0A6BEB', '#1B8445', '#7A4FE0', '#C93A78', '#B85A0B', '#5B606B']

/** @returns {string | undefined} A stored bubble color other than the default. */
export function readBubble(value) {
  const color = hex(value)
  return color === BUBBLES[0] ? undefined : color
}

/** @returns {string} White where it reads well or better than ink on `color`, ink elsewhere. */
export function onBubble(color) {
  const white = contrast(color, '#FFFFFF')
  return white >= 4.5 || white > contrast(color, '#111111') ? '#fff' : '#111'
}

/** Color the user's bubbles in chats with partners. Without a choice the design tokens hold. */
export function applyBubble(root, color) {
  for (const [name, value] of [['bubble', color], ['on-bubble', color && onBubble(color)]]) {
    if (value) root.style.setProperty('--vora-' + name, value)
    else root.style.removeProperty('--vora-' + name)
  }
}
