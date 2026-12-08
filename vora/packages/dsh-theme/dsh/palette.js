// Vora's colour system (DESIGN.md §2): Radix gray neutrals, the 12-step mist accent built around #C3D0DE (hue 211°),
// Radix red/green/amber states. These are the only hex values the theme paints; everything else derives from them.

// Semantic roles, per mode. Dark is read from the dark scales, never inverted from light. `shell` is the one surface of
// the window (rail, top band, around the panel) and `stage` the inset panel the conversation and pages sit on (§2.2).
export const VORA_COLORS = Object.freeze({
  light: Object.freeze({
    canvas: '#FFFFFF', surface: '#F9F9F9', control: '#F0F0F0', overlay: '#E8E8E8', elevate: '#FFFFFF', well: '#F0F0F0',
    shell: '#F0F0F0', stage: '#FFFFFF',
    line: '#D9D9D9', 'line-strong': '#8D8D8D', ink: '#202020', muted: '#646464', faint: '#8D8D8D',
    primary: '#202020', 'primary-hover': '#111111', 'on-primary': '#FFFFFF',
    accent: '#4B6581', 'accent-hover': '#3E566F', 'on-accent': '#FFFFFF', 'accent-soft': '#EEF2F6', 'accent-tint': '#C3D0DE',
    'accent-line': '#9FB2C6', 'accent-text': '#445B74', 'accent-ink': '#1B2632',
    glow: '#5D76AD', 'glow-hot': '#1F2C4C',
    error: '#CE2C31', 'error-soft': '#FEEBEC', success: '#218358', 'success-soft': '#E6F6EB', warning: '#AB6400', 'warning-soft': '#FFF7C2',
    frame: '#111111', 'on-media': '#FFFFFF',
  }),
  dark: Object.freeze({
    canvas: '#111111', surface: '#191919', control: '#222222', overlay: '#2A2A2A', elevate: '#222222', well: '#111111',
    shell: '#111111', stage: '#191919',
    line: '#3A3A3A', 'line-strong': '#6E6E6E', ink: '#EEEEEE', muted: '#B4B4B4', faint: '#6E6E6E',
    primary: '#EEEEEE', 'primary-hover': '#FFFFFF', 'on-primary': '#111111',
    accent: '#C3D0DE', 'accent-hover': '#DAE3EC', 'on-accent': '#111111', 'accent-soft': '#1D232B', 'accent-tint': '#33414F',
    'accent-line': '#50657C', 'accent-text': '#BDCBDB', 'accent-ink': '#E8EDF3',
    glow: '#C9D5F4', 'glow-hot': '#FFFFFF',
    error: '#FF9592', 'error-soft': '#3B1219', success: '#3DD68C', 'success-soft': '#132D21', warning: '#FFCA16', 'warning-soft': '#302008',
    frame: '#111111', 'on-media': '#FFFFFF',
  }),
})

// Official aliases resolve through mode-independent static scales and pick a different step per mode, so each scale is
// one light-to-dark ramp. The neutral steps are Radix gray chosen to keep each official step's lightness, with the dark
// layers placed so the official background aliases land on Vora's canvas/surface/control/overlay.
export const NEUTRAL_SCALES = Object.freeze({
  'neutral-bluish': { '00': '#FFFFFF', 50: '#FCFCFC', 60: '#F9F9F9', 75: '#F0F0F0', 100: '#EEEEEE', 150: '#E8E8E8', 200: '#E0E0E0', 300: '#CECECE', 400: '#B4B4B4', 500: '#8D8D8D', 600: '#838383', 700: '#646464', 750: '#484848', 800: '#2A2A2A', 850: '#222222', 875: '#191919', 900: '#151515', 950: '#111111', 1000: '#0B0B0B' },
  neutral: { '00': '#FFFFFF', 50: '#FCFCFC', 100: '#F9F9F9', 150: '#EEEEEE', 200: '#E8E8E8', 250: '#E0E0E0', 300: '#D9D9D9', 400: '#B4B4B4', 500: '#838383', 550: '#646464', 600: '#606060', 700: '#3A3A3A', 800: '#2A2A2A', 850: '#222222', 900: '#111111', 1000: '#000000' },
})

// The official blue/deepseek accent ramp re-pointed to mist: light steps of the light scale, deep steps of the dark scale.
const MIST = { 50: '#F7F9FB', 75: '#EEF2F6', 100: '#E6ECF2', 200: '#D3DCE7', 300: '#C3D0DE', 400: '#9FB2C6', 450: '#4B6581', 500: '#4B6581', 600: '#3E566F', 700: '#33414F', 800: '#232C36', 900: '#1D232B', 950: '#15191E' }
export const ACCENT_SCALES = Object.freeze({
  blue: { 50: MIST[50], '50p': MIST[50], 75: MIST[75], 100: MIST[100], 300: MIST[300], 400: MIST[400], 450: MIST[450], 500: MIST[500], 600: MIST[600], 800: MIST[800], 900: MIST[900], 950: MIST[950] },
  deepseek: { 50: MIST[50], 100: MIST[100], 200: MIST[200], 300: MIST[300], 400: MIST[400], 450: MIST[450], 500: MIST[500], 600: MIST[600], '700-delete': MIST[700], 800: MIST[800], 900: MIST[900] },
})

const toLinear = channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4

export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(index => toLinear(parseInt(hex.slice(index, index + 2), 16) / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}
