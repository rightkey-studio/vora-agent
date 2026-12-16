import { BRAND_CSS, registerBrand } from './brand.js'
import { WINDOWS_TITLEBAR_CSS } from './windows-titlebar.js'
import { FONT_CSS } from './fonts.js'
import { SCROLLBAR_CSS, trackScrolling } from './scrollbar.js'
import { SHELL_CSS, STAGE_BAND } from './shell.js'
import { ACCENT_SCALES, NEUTRAL_SCALES, VORA_COLORS } from './palette.js'
import { createPanel, mountWallpaper } from './wallpaper.js'

export const inject = ['theme', 'slots']
export const THEME_SOURCE = '@dsh-plugins/dsh-theme'

const both = value => ({ light: value, dark: value })
const byMode = role => ({ light: VORA_COLORS.light[role], dark: VORA_COLORS.dark[role] })
const scaleTokens = scales => Object.fromEntries(Object.entries(scales).flatMap(([name, steps]) => Object.entries(steps).map(([step, value]) => [`--dsw-static-${name}-${step}`, both(value)])))

// The official shell, retinted to Vora (DESIGN.md §11). Re-pointing the static scales retints every alias in both modes;
// the role aliases the shell is read by are then pinned to Vora's exact values, because the official steps fall one
// layer off Vora's (official dark text is #FCFCFC, Vora's ink is #EEEEEE). Literal blue-grey aliases that bypass the
// scales are replaced with Vora's neutral ones. The send button keeps a literal white glyph, so its fill stays the light
// accent (6.04:1) in both modes; Vora's own primary is neutral and plugins reach it through --vora-primary.
export function themeTokens() {
  return {
    ...scaleTokens(ACCENT_SCALES),
    ...scaleTokens(NEUTRAL_SCALES),
    // The window's one surface (DESIGN.md §7.1): the base background is the shell, and the rail is filled with it too.
    // The inset panel re-declares the base as the stage for the official code inside it (shell.js).
    '--dsw-alias-bg-base': byMode('shell'),
    '--dsw-alias-bg-layer-1': { light: VORA_COLORS.light.canvas, dark: VORA_COLORS.dark.surface },
    '--dsw-alias-bg-layer-2': { light: VORA_COLORS.light.canvas, dark: VORA_COLORS.dark.control },
    '--dsw-alias-bg-layer-3': { light: VORA_COLORS.light.canvas, dark: VORA_COLORS.dark.overlay },
    '--dsw-alias-label-primary': byMode('ink'),
    '--dsw-alias-label-secondary': byMode('muted'),
    '--dsw-alias-label-tertiary': byMode('faint'),
    '--dsw-alias-label-primary-inverted': byMode('on-primary'),
    '--dsw-alias-button-primary-fill': byMode('primary'),
    '--dsw-alias-button-primary-hover': byMode('primary-hover'),
    '--dsw-alias-state-business-primary': byMode('accent'),
    '--dsw-alias-state-error-primary': byMode('error'),
    '--dsw-alias-link': byMode('accent-text'),
    '--dsw-alias-button-info-fill': both(VORA_COLORS.light.accent),
    '--dsw-alias-button-info-hover': both(VORA_COLORS.light['accent-hover']),
    '--dsw-alias-brand-primary-new-colorprimary-new-color': byMode('accent'),
    '--dsw-alias-onboarding-accent': both(VORA_COLORS.light.accent),
    '--dsw-gradient-onboarding-blue-stops': both(`${ACCENT_SCALES.deepseek[500]} 18.75%, ${ACCENT_SCALES.deepseek[400]} 51.78%, ${ACCENT_SCALES.deepseek[300]} 86.252%, ${ACCENT_SCALES.deepseek[500]}`),
    '--dsw-alias-border-l1': { light: '#0000000F', dark: '#FFFFFF0F' },
    '--dsw-alias-border-l2': { light: '#0000001A', dark: '#FFFFFF1C' },
    '--dsw-alias-border-l3': { light: '#00000024', dark: '#FFFFFF29' },
    '--dsw-alias-interactive-bg-hover': { light: '#0000000F', dark: '#FFFFFF14' },
    '--dsw-alias-interactive-bg-active': { light: '#0000001A', dark: '#FFFFFF24' },
    '--dsw-alias-interactive-bg-hover-accent': { light: '#00000024', dark: '#FFFFFF3D' },
    '--dsw-menu-surface-fill': { light: '#FFFFFF8C', dark: '#2222228C' },
    '--dsw-alias-menu-group-header-fill': { light: '#FFFFFFF0', dark: '#222222F0' },
    '--dsw-alias-bg-mask-drop': { light: '#FFFFFFB3', dark: '#111111B3' },
    '--dsw-alias-onboarding-secondary-fill': { light: '#FFFFFF', dark: '#2A2A2A' },
    '--dsw-alias-button-tool-bar-fill-invisible': both('#1111115C'),
    '--dsw-alias-button-tool-bar-fill': both('#3A3A3A80'),
    '--dsw-alias-button-tool-bar-hover': both('#3A3A3A99'),
    '--dsw-linear-think-select': { light: 'linear-gradient(180deg, #F9F9F9 20.19%, #F9F9F900 100%)', dark: 'linear-gradient(180deg, #191919 20.19%, #19191900 100%)' },
    '--dsw-linear-gradient-think': { light: 'linear-gradient(180deg, #FFFFFF 20.19%, #FFFFFF00 100%)', dark: 'linear-gradient(180deg, #111111 20.19%, #11111100 100%)' },
    '--dsw-specific-sidebar-fill': byMode('shell'),
  }
}

// Vora style contract (DESIGN.md §0): plugins read these as `var(--vora-*, <official DSH token>)`. Declared on body,
// where the official aliases live; the theme alone owns the mode, platform and preference fallbacks.
const roles = mode => Object.fromEntries(Object.entries(VORA_COLORS[mode]).map(([role, value]) => [`--vora-${role}`, value]))
const VORA_SHARED = {
  '--vora-radius-xs': '4px',
  '--vora-radius-sm': '8px',
  '--vora-radius-input': '10px',
  '--vora-radius-button': '12px',
  '--vora-radius-card': '16px',
  '--vora-radius-composer': '20px',
  '--vora-radius-full': '9999px',
  // The window band above the inset panel (DESIGN.md §7.1): its height, its row centred on the window buttons, and the
  // tallest control a band row holds. Product pages build their top bar from these (§7.2).
  '--vora-band': STAGE_BAND,
  '--vora-band-control': '28px',
  '--vora-ease-enter': 'cubic-bezier(0.16, 1, 0.3, 1)',
  '--vora-duration-feedback': '150ms',
  '--vora-pop-in': '200ms cubic-bezier(0.25, 1, 0.5, 1)',
  '--vora-pop-out': '130ms cubic-bezier(0.4, 0, 1, 1)',
  '--vora-panel-in': '240ms cubic-bezier(0.25, 1, 0.5, 1)',
  '--vora-panel-out': '180ms cubic-bezier(0.4, 0, 1, 1)',
  '--vora-motion-highlight': '180ms cubic-bezier(0.16, 1, 0.3, 1)',
  '--vora-motion-caret': '240ms cubic-bezier(.4, 0, .2, 1)',
  '--vora-motion-press': '160ms cubic-bezier(0.23, 1, 0.32, 1)',
  '--vora-scrim': 'rgb(0 0 0 / 40%)',
  '--vora-scrim-filter': 'blur(4px)',
}
// The cobalt liquid metal of Vora's marks (vora-frontend src/metal/alloys.js), per mode: the shader's tint, how far its
// darkest bands are lifted towards the tint, and whether it paints for a light page. A plugin that draws the metal
// reads these instead of the mode; on a light page the alloy is a step deeper, on a dark one the dark bands are lifted.
const METAL = {
  light: { '--vora-metal-tint': '#5D76AD', '--vora-metal-lift': '0', '--vora-metal-scheme': 'light' },
  dark: { '--vora-metal-tint': '#93ABE9', '--vora-metal-lift': '0.5', '--vora-metal-scheme': 'dark' },
}
const VORA_LIGHT = {
  ...roles('light'),
  ...VORA_SHARED,
  // Rows, navigation and menu current items: neutral, a step deeper than the overlay hover (§2.3, §2.4).
  '--vora-selected': 'color-mix(in srgb, var(--vora-ink) 9%, transparent)',
  '--vora-edge-rail': 'rgb(0 0 0 / 10%)',
  '--vora-edge-float': 'rgb(0 0 0 / 8%)',
  '--vora-edge-inner': 'rgb(0 0 0 / 6%)',
  '--vora-glass-thin': 'rgb(255 255 255 / 42%)',
  '--vora-glass-thin-filter': 'blur(28px) saturate(1.6)',
  '--vora-glass-bar': 'rgb(255 255 255 / 50%)',
  '--vora-glass-bar-filter': 'blur(28px) saturate(1.6) brightness(1.05)',
  '--vora-glass-panel': 'color-mix(in srgb, var(--vora-elevate) 90%, transparent)',
  '--vora-glass-panel-filter': 'blur(40px) saturate(120%)',
  '--vora-glass-shadow': '0 8px 28px rgb(0 0 0 / 12%)',
  // The raised key (§2.4): solid, so the top inner highlight is allowed (U-041 governs glass only).
  '--vora-raised-fill': 'linear-gradient(180deg, #FFFFFF, #F6F6F6)',
  '--vora-raised-fill-hover': 'linear-gradient(180deg, #FFFFFF, #FAFAFA)',
  '--vora-raised-shadow': '0 0 0 1px rgb(0 0 0 / 7%), 0 1px 1px rgb(0 0 0 / 5%), 0 3px 8px -2px rgb(0 0 0 / 12%), inset 0 1px 0 rgb(255 255 255 / 95%), inset 0 -1px 0 rgb(0 0 0 / 3%)',
  '--vora-raised-shadow-pressed': '0 0 0 1px rgb(0 0 0 / 8%), inset 0 1px 2px rgb(0 0 0 / 8%)',
  '--vora-raised-kbd': 'color-mix(in srgb, var(--vora-ink) 5.5%, transparent)',
  ...METAL.light,
}
const VORA_DARK = {
  ...roles('dark'),
  '--vora-selected': 'color-mix(in srgb, var(--vora-ink) 10%, transparent)',
  '--vora-edge-rail': 'rgb(255 255 255 / 11%)',
  '--vora-edge-float': 'rgb(255 255 255 / 8%)',
  '--vora-edge-inner': 'rgb(255 255 255 / 6%)',
  '--vora-glass-thin': 'rgb(255 255 255 / 4.5%)',
  '--vora-glass-bar': 'rgb(22 22 24 / 34%)',
  '--vora-glass-bar-filter': 'blur(28px) saturate(1.6) brightness(.8)',
  '--vora-glass-panel': 'color-mix(in srgb, var(--vora-elevate) 90%, transparent)',
  '--vora-glass-panel-filter': 'blur(40px) saturate(120%)',
  '--vora-glass-shadow': '0 8px 28px rgb(0 0 0 / 40%)',
  '--vora-raised-fill': 'linear-gradient(180deg, #2B2B2C, #222223)',
  '--vora-raised-fill-hover': 'linear-gradient(180deg, #303031, #262627)',
  '--vora-raised-shadow': '0 0 0 1px rgb(255 255 255 / 7%), 0 1px 1px rgb(0 0 0 / 45%), 0 4px 10px -3px rgb(0 0 0 / 60%), inset 0 1px 0 rgb(255 255 255 / 7%)',
  '--vora-raised-shadow-pressed': '0 0 0 1px rgb(255 255 255 / 6%), inset 0 1px 2px rgb(0 0 0 / 35%)',
  '--vora-raised-kbd': 'rgb(0 0 0 / 28%)',
  ...METAL.dark,
}
// Windows, engines without backdrop-filter, reduced transparency and forced colours: glass turns solid and unblurred.
const VORA_SOLID = {
  '--vora-glass-thin': 'var(--vora-surface)',
  '--vora-glass-thin-filter': 'none',
  '--vora-glass-bar': 'var(--vora-surface)',
  '--vora-glass-bar-filter': 'none',
  '--vora-glass-panel': 'var(--vora-elevate)',
  '--vora-glass-panel-filter': 'none',
  '--vora-scrim-filter': 'none',
}

// Bridge for plugins not yet moved to --vora-* (DESIGN.md migration state): the old contract names now resolve to Vora
// values, so every plugin shows Vora colours at once. Each line goes away with the last plugin that reads it.
const SDSH_BRIDGE = {
  '--sdsh-radius-action': 'var(--vora-radius-button)',
  '--sdsh-primary-fill': 'var(--vora-primary)',
  '--sdsh-primary-hover': 'var(--vora-primary-hover)',
  '--sdsh-primary-pressed': 'var(--vora-primary-hover)',
  '--sdsh-on-primary': 'var(--vora-on-primary)',
  '--sdsh-segment-track': 'color-mix(in srgb, var(--vora-ink) 6%, transparent)',
  '--sdsh-float-surface': 'var(--vora-glass-panel)',
  '--sdsh-float-filter': 'var(--vora-glass-panel-filter)',
  '--sdsh-float-shadow': 'var(--vora-glass-shadow)',
  '--sdsh-scrim': 'var(--vora-scrim)',
  '--sdsh-scrim-filter': 'var(--vora-scrim-filter)',
  '--sdsh-shell-opacity': '100%',
  '--sdsh-shell-filter': 'none',
  '--sdsh-shell-aurora': '0%',
  '--sdsh-bar-surface': 'var(--vora-glass-bar)',
  '--sdsh-bar-filter': 'var(--vora-glass-bar-filter)',
  '--sdsh-page-surface': 'var(--vora-stage)',
  '--sdsh-page-filter': 'none',
  '--sdsh-page-shadow': 'none',
  '--sdsh-panel-surface': 'var(--vora-surface)',
  '--sdsh-inset-surface': 'var(--vora-control)',
}

export const VORA_TOKENS = { light: VORA_LIGHT, dark: VORA_DARK, solid: VORA_SOLID }
export const SDSH_BRIDGE_TOKENS = SDSH_BRIDGE
const declarations = tokens => Object.entries(tokens).map(([name, value]) => `${name}:${value}`).join(';')
// The official radius scale re-pointed to Vora's (DESIGN.md §4): every card, dialog and panel is 16px, so the official
// 20px (xl) and 28px (panel) steps land on the card step; text fields and the composer read their own steps through
// --dsw-radius-input and --dsw-radius-composer, steps the radius-scale patch adds to the official base sheet
// (UPSTREAM_CHANGES.md).
// 4, 8, 12 and 16 already match.
const RADIUS_SCALE = {
  '--dsw-radius-input': 'var(--vora-radius-input)',
  '--dsw-radius-composer': 'var(--vora-radius-composer)',
  '--dsw-radius-xl': 'var(--vora-radius-card)',
  '--dsw-radius-panel': 'var(--vora-radius-card)',
}
export const CONTRACT_CSS = `body{${declarations(VORA_LIGHT)};${declarations(SDSH_BRIDGE)};${declarations(RADIUS_SCALE)}}
body[data-ds-dark-theme]{${declarations(VORA_DARK)}}
:root[data-platform="win32"] body{${declarations(VORA_SOLID)}}
@supports not (backdrop-filter: blur(1px)){:root body{${declarations(VORA_SOLID)}}}
@media (prefers-reduced-transparency: reduce), (forced-colors: active){:root body{${declarations(VORA_SOLID)}}}`

function styleElement(name, text) {
  const style = document.createElement('style')
  style.dataset.dshTheme = name
  style.textContent = text
  document.head.append(style)
  return style
}

export function apply(ctx) {
  ctx.effect(() => {
    const styles = [['vora', CONTRACT_CSS], ['fonts', FONT_CSS], ['shell', SHELL_CSS], ['scrollbar', SCROLLBAR_CSS], ['brand', BRAND_CSS]].map(([name, text]) => styleElement(name, text))
    if (document.documentElement.hasAttribute('data-windows-titlebar')) styles.push(styleElement('windows-titlebar', WINDOWS_TITLEBAR_CSS))
    const removeTokens = ctx.theme.overrideTokens(THEME_SOURCE, themeTokens())
    const stopScrolling = trackScrolling()
    return () => { stopScrolling(); removeTokens(); styles.forEach(style => style.remove()) }
  }, 'dsh-theme: vora')
  const appearance = mountWallpaper(ctx, styleElement)
  ctx.slots.inject('dsh-plugins.panel.appearance', function* () { yield ctx.slots.register({ name: 'dsh-plugins.panel.appearance', key: 'theme' }, createPanel(appearance)) })
  registerBrand(ctx.slots)
}
