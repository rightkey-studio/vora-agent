/** Shared CSS variable token adapter for Vora product and preferences builds. */

const aliases = {
  'alias-bg-base': 'stage', 'alias-bg-layer-1': 'surface', 'alias-bg-layer-2': 'control', 'alias-bg-mask-1': 'scrim',
  'alias-bg-skeleton': 'control', 'alias-border-l1': 'border-l1', 'alias-border-l2': 'border-l2',
  'alias-button-primary-fill': 'primary', 'alias-button-primary-hover': 'primary-hover',
  'alias-interactive-bg-active': 'selected', 'alias-interactive-bg-hover': 'hover',
  'alias-label-primary': 'ink', 'alias-label-primary-inverted': 'on-primary', 'alias-label-secondary': 'muted',
  'alias-label-tertiary': 'faint', 'alias-link': 'accent-text', 'alias-state-business-primary': 'accent',
  'alias-state-error-primary': 'error', 'alias-state-success-primary': 'success', 'alias-state-warn-primary': 'warning',
  'alias-tooltip-bg': 'primary', 'elevation-panel': 'shadow', 'font-family': 'font', 'mask-blur': 'blur-thin',
  'menu-backdrop-filter': 'blur-panel', 'specific-menu': 'glass-panel', 'bar-filter': 'blur-thin', 'bar-surface': 'glass-bar',
  'float-filter': 'blur-panel', 'float-shadow': 'shadow', 'float-surface': 'glass-panel', 'inset-surface': 'control',
  'on-primary': 'on-primary', 'panel-surface': 'surface', 'primary-fill': 'primary', 'primary-hover': 'primary-hover',
  'primary-pressed': 'primary-pressed', 'radius-action': 'radius-input', scrim: 'scrim', 'scrim-filter': 'blur-thin',
  'font-mono': 'font-mono', 'radius-sm': 'radius-sm', 'segment-track': 'control', 'frame-leading-clearance': 'frame-leading-clearance',
}

const textRoles = { 11: 'micro', 12: 'caption', 13: 'text', 14: 'body', 16: 'title' }

/** @returns {string} Shared desktop sizes for embedded styles, leaving icon and control dimensions intact. */
export function adaptTextSizes(source) {
  return source.replace(/(\bfont(?:-size)?:\s*(?:[1-9]00 )?)(11|12|13|14|16)px\b/gu,
    (_, prefix, size) => prefix + 'var(--vora-' + textRoles[size] + ')')
}

/** @returns {string} Product source with legacy shell variables mapped to Vora tokens. */
export function adaptTokens(file, text) {
  return adaptTextSizes(text).replace(/--(?:dsw|sdsh|dsh)-([\w-]+)/gu, (_, token) => {
    if (!Object.hasOwn(aliases, token)) throw Error('Unknown product token in ' + file + ': ' + token)
    return '--vora-' + aliases[token]
  })
}
